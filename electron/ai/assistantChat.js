import * as repo from "../database/aiRegistryRepository.js";
import { purposeById } from "./aiCatalog.js";
import { assignmentOf, ensureImageModels } from "./aiConfigService.js";
import { purposeStatus, runTask } from "./aiRouter.js";

const MAX_MESSAGES = 40;
const MAX_CONTENT_LENGTH = 12_000;

const BASE_PROMPT =
  "You are TodoDesk's assistant. Help with planning, writing, summarizing, and explaining text. Keep answers concise. Do not claim you created, edited, or deleted tasks or clipboard items.";

const MODE_PROMPTS = {
  assistant: BASE_PROMPT,
  coding: `${BASE_PROMPT} Focus on accurate code and careful step-by-step reasoning.`,
  summarization: `${BASE_PROMPT} Summarize the user's text clearly and briefly.`,
  translation: `${BASE_PROMPT} Translate the user's text into the language they ask for, or into English if none is given.`,
  image: "",
  writing: `${BASE_PROMPT} Draft, rewrite, or proofread text in the tone and format the user asks for. Return the finished text.`,
  planning: `${BASE_PROMPT} Turn the user's goal into a clear, ordered plan with concrete steps and realistic timing.`,
  brainstorming: `${BASE_PROMPT} Suggest a varied list of original, practical ideas, each with a short explanation.`,
  learning: `${BASE_PROMPT} Teach the topic step by step in plain language, with an example, and check understanding at the end.`,
};

export const chatPurpose = (purpose) => (Object.hasOwn(MODE_PROMPTS, purpose) ? purpose : "assistant");

/** Messages and instructions that a chat request would send for this history. */
export function chatContext(messages, purpose) {
  const mode = chatPurpose(purpose);
  const history = Array.isArray(messages) ? messages : [];
  const included = [];
  for (const message of history.slice(-MAX_MESSAGES)) {
    const role = message?.role;
    const content = typeof message?.content === "string" ? message.content.trim() : "";
    if ((role === "user" || role === "assistant") && content) {
      included.push({ role, content: content.slice(0, MAX_CONTENT_LENGTH) });
    }
  }
  if (mode === "image") {
    return { purpose: mode, system: "", messages: included.filter((m) => m.role === "user").slice(-1), omittedMessages: 0 };
  }
  return {
    purpose: mode,
    system: MODE_PROMPTS[mode],
    messages: included,
    omittedMessages: Math.max(0, history.length - Math.min(history.length, MAX_MESSAGES)),
  };
}

async function status(purpose, fresh) {
  const result = await purposeStatus(purpose, { fresh });
  return {
    available: result.connected,
    modelReady: result.ready,
    model: result.model?.displayName ?? "",
    provider: result.provider?.name ?? "",
    message: result.message,
  };
}

export async function getAiStatus(purpose, fresh) {
  if (purpose === "image") {
    await ensureImageModels();
  }
  const modes = Object.keys(MODE_PROMPTS)
    .filter((id) => {
      const assignment = assignmentOf(id);
      // Image Generation stays listed so it can set up a model or explain what is missing.
      if (id === "image" && !assignment?.primaryModelId) {
        return true;
      }
      return id === "assistant" || (assignment?.enabled && assignment.primaryModelId);
    })
    .map((id) => ({ id, label: purposeById(id).label }));
  return {
    ...(await status(chatPurpose(purpose), fresh === true)),
    modes,
    persistConversations: repo.getPreferences().persistConversations,
  };
}

export const getVisionStatus = (fresh) => status("vision", fresh === true);

function normalizeMessages(messages, purpose) {
  if (!Array.isArray(messages) || messages.length === 0) {
    throw new Error("Enter a message before sending.");
  }
  const normalized = [];
  for (const message of messages.slice(-MAX_MESSAGES)) {
    const role = message?.role;
    const content = typeof message?.content === "string" ? message.content.trim() : "";
    if (role !== "user" && role !== "assistant") {
      throw new Error("The conversation contains an unsupported message.");
    }
    if (content) {
      normalized.push({ role, content: content.slice(0, MAX_CONTENT_LENGTH) });
    }
  }
  if (normalized.at(-1)?.role !== "user") {
    throw new Error("Enter a message before sending.");
  }
  return [{ role: "system", content: MODE_PROMPTS[purpose] }, ...normalized];
}

export async function streamChatWithAi(messages, { onChunk, onStatus, purpose, conversationId, auto } = {}) {
  const mode = chatPurpose(purpose);
  const normalized = normalizeMessages(messages, mode);
  if (mode === "image") {
    await ensureImageModels();
    return runTask(mode, { messages: normalized.slice(-1), onStatus, conversationId, auto: auto === true });
  }
  return runTask(mode, { messages: normalized, onChunk, onStatus, conversationId, auto: auto === true });
}

export async function analyzeImageWithVision({ prompt, base64Image, mimeType, conversationId, onStatus, auto, autoPrompt }) {
  const text = typeof prompt === "string" ? prompt.trim() : "";
  if (!text) {
    throw new Error("Enter a prompt for the image analysis.");
  }
  if (typeof base64Image !== "string" || !base64Image.trim()) {
    throw new Error("Invalid image.");
  }
  return runTask("vision", {
    messages: [{ role: "user", content: text, images: [{ mimeType, data: base64Image }] }],
    conversationId,
    onStatus,
    auto: auto === true,
    autoPrompt,
  });
}
