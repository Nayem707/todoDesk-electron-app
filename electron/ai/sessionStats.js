import * as activities from "../database/aiActivityRepository.js";
import * as aiRepository from "../database/aiRepository.js";
import * as repo from "../database/aiRegistryRepository.js";
import { purposeById } from "./aiCatalog.js";
import { assignmentOf, resolveModel } from "./aiConfigService.js";
import { chatContext } from "./assistantChat.js";

/** Rough token count from text length. Provider totals replace this when a reply reports them. */
export function estimateTokens(text) {
  const value = typeof text === "string" ? text : "";
  return value ? Math.max(1, Math.ceil(value.length / 4)) : 0;
}

function assignedModel(purposeId) {
  const assignment = assignmentOf(purposeId);
  if (!assignment?.primaryModelId) {
    return { model: "", contextWindow: null };
  }
  try {
    const resolved = resolveModel(assignment.primaryModelId, purposeById(purposeId));
    return { model: resolved.model.displayName, contextWindow: resolved.model.contextWindow ?? null };
  } catch {
    const model = repo.getModel(assignment.primaryModelId);
    return { model: model?.displayName ?? "", contextWindow: model?.contextWindow ?? null };
  }
}

function sumKnown(rows, key) {
  const known = rows.filter((row) => Number.isFinite(row[key]));
  return known.length ? known.reduce((total, row) => total + row[key], 0) : null;
}

export function getSessionStats(conversationId, purpose) {
  const bundle = aiRepository.getConversationBundle(conversationId);
  const context = chatContext(bundle.messages, purpose);
  const instructionTokens = estimateTokens(context.system);
  const conversationTokens = context.messages.reduce((total, message) => total + estimateTokens(message.content), 0);
  const firstMessage = bundle.messages[0]?.createdAt;
  const lastMessage = bundle.messages.at(-1)?.createdAt;
  if (firstMessage && lastMessage) {
    const others = aiRepository
      .getAllConversations()
      .filter((conversation) => conversation.id !== conversationId)
      .map((conversation) => [conversation.createdAt, conversation.updatedAt]);
    const end = new Date(Date.parse(lastMessage) + 120_000).toISOString();
    repo.claimConversationUsage(conversationId, firstMessage, end, others);
  }
  const requests = repo.listConversationUsage(conversationId);
  backfillActivities(bundle.conversation, bundle.messages, requests);
  const succeeded = requests.filter((row) => row.success);
  const durations = requests.map((row) => row.durationMs).filter(Number.isFinite);
  const last = requests.at(-1) ?? null;
  const assigned = assignedModel(context.purpose);

  return {
    conversationId,
    model: assigned.model,
    contextWindow: assigned.contextWindow,
    context: {
      estimatedTokens: instructionTokens + conversationTokens,
      instructionTokens,
      conversationTokens,
      messageCount: context.messages.length,
      omittedMessages: context.omittedMessages,
    },
    messages: {
      total: bundle.messages.length,
      user: bundle.messages.filter((message) => message.role === "user").length,
      assistant: bundle.messages.filter((message) => message.role === "assistant").length,
    },
    totals: {
      requests: requests.length,
      succeeded: succeeded.length,
      failed: requests.length - succeeded.length,
      inputTokens: sumKnown(requests, "inputTokens"),
      outputTokens: sumKnown(requests, "outputTokens"),
      tokenRequests: requests.filter((row) => Number.isFinite(row.inputTokens) || Number.isFinite(row.outputTokens)).length,
      averageMs: durations.length ? Math.round(durations.reduce((total, value) => total + value, 0) / durations.length) : null,
    },
    lastRequest: last,
    requests: requests.slice(-30).reverse(),
    models: modelUsage(requests),
    activities: withReplyTokens(activities.listActivities(conversationId), requests),
  };
}

function modelUsage(requests) {
  const groups = new Map();
  for (const row of requests) {
    const modelName = row.modelName || "Unknown model";
    const current = groups.get(modelName) ?? {
      modelName,
      requests: 0,
      succeeded: 0,
      failed: 0,
      inputTokens: null,
      outputTokens: null,
    };
    current.requests += 1;
    if (row.success) {
      current.succeeded += 1;
    } else {
      current.failed += 1;
    }
    if (Number.isFinite(row.inputTokens) || Number.isFinite(row.outputTokens)) {
      current.inputTokens = (current.inputTokens ?? 0) + (row.inputTokens ?? 0);
      current.outputTokens = (current.outputTokens ?? 0) + (row.outputTokens ?? 0);
    }
    groups.set(modelName, current);
  }
  return [...groups.values()];
}

function replyUsage(row) {
  const inputTokens = Number.isFinite(row?.inputTokens) ? row.inputTokens : null;
  const outputTokens = Number.isFinite(row?.outputTokens) ? row.outputTokens : null;
  return {
    inputTokens,
    outputTokens,
    tokenCount: inputTokens === null && outputTokens === null ? null : (inputTokens ?? 0) + (outputTokens ?? 0),
  };
}

function withReplyTokens(rows, requests) {
  const unused = requests.filter((row) => row.success);
  const usageById = new Map();
  for (const activity of [...rows].reverse()) {
    if (activity.activityType !== "reply_received") {
      continue;
    }
    const index = unused.findIndex((row) => row.createdAt <= activity.createdAt);
    const match = index >= 0 ? unused.splice(index, 1)[0] : unused.shift();
    usageById.set(activity.id, replyUsage(match));
  }
  return rows.map((activity) =>
    activity.activityType === "reply_received" ? { ...activity, ...usageById.get(activity.id) } : activity
  );
}

function backfillActivities(conversation, messages, requests) {
  if (!conversation) {
    return;
  }
  const stored = activities.listActivities(conversation.id);
  const has = (type, createdAt) => stored.some((item) => item.activityType === type && item.createdAt === createdAt);
  if (!stored.some((item) => item.activityType === "chat_created")) {
    activities.recordActivity(
      conversation.id,
      { activityType: "chat_created", description: "Chat started" },
      conversation.createdAt
    );
  }
  for (const message of messages) {
    if (message.role === "user") {
      const type = message.imagePath ? "image_sent" : "message_sent";
      if (!has(type, message.createdAt)) {
        activities.recordActivity(
          conversation.id,
          { activityType: type, description: message.imagePath ? "Image sent" : "Message sent" },
          message.createdAt
        );
      }
    } else if (message.role === "assistant" && !has("reply_received", message.createdAt)) {
      const reply = [...requests].reverse().find((row) => row.success && row.createdAt <= message.createdAt);
      activities.recordActivity(
        conversation.id,
        {
          activityType: "reply_received",
          description: reply?.modelName ? `Reply received · ${reply.modelName}` : "Reply received",
          newValue: reply?.modelName,
        },
        message.createdAt
      );
    }
  }
  for (const row of requests.filter((item) => !item.success && !has("request_failed", item.createdAt))) {
    activities.recordActivity(
      conversation.id,
      {
        activityType: "request_failed",
        description: row.errorCode ? `Request failed · ${row.errorCode}` : "Request failed",
        newValue: row.errorCode,
      },
      row.createdAt
    );
  }
}
