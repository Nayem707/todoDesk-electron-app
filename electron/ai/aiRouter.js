import * as repo from "../database/aiRegistryRepository.js";
import { adapterFor } from "./adapters/index.js";
import { purposeById, supportsPurpose } from "./aiCatalog.js";
import { assignmentOf, checkProvider, invalidateCheck, providerContext, resolveModel } from "./aiConfigService.js";
import { AiError, FALLBACK_CODES, RETRYABLE_CODES, toAiError } from "./aiErrors.js";
import { rankModels } from "./autoModel.js";

const AUTO_ATTEMPTS = 3;

const label = ({ provider, model }) => `${provider.name} / ${model.displayName}`;

function assignmentFor(purposeId) {
  const purpose = purposeById(purposeId);
  if (!purpose) {
    throw new AiError("INVALID_CONFIG", "Unknown AI purpose.");
  }
  const assignment = assignmentOf(purpose.id);
  if (purpose.requires.includes("image") && !assignment?.primaryModelId) {
    throw new AiError("MODEL_NOT_FOUND", "No image model is available. Add one with the Image generation capability in AI Settings.");
  }
  if (!assignment?.enabled) {
    throw new AiError("PURPOSE_DISABLED", `${purpose.label} is turned off. Enable it in AI Settings.`);
  }
  if (!assignment.primaryModelId) {
    throw new AiError("MODEL_NOT_FOUND", `No model is assigned to ${purpose.label}. Choose one in AI Settings.`);
  }
  return { purpose, assignment };
}

function estimateCost(model, inputTokens, outputTokens) {
  const { inputPrice, outputPrice } = model.metadata;
  if (![inputPrice, outputPrice, inputTokens, outputTokens].every(Number.isFinite)) {
    return null;
  }
  return (inputTokens * inputPrice + outputTokens * outputPrice) / 1_000_000;
}

function record(entry) {
  try {
    repo.recordUsage(entry);
  } catch (error) {
    console.error("[ai] could not record usage", error?.message);
  }
}

function delay(ms, signal) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener(
      "abort",
      () => {
        clearTimeout(timer);
        reject(new AiError("CANCELLED", "The request was cancelled."));
      },
      { once: true }
    );
  });
}

async function execute(target, purpose, task, prefs, fallback) {
  const { provider, model } = target;
  const onChunk = prefs.streaming ? task.onChunk : undefined;
  const adapter = adapterFor(provider);
  const imaging = purpose.requires?.includes("image");
  for (let attempt = 0; ; attempt += 1) {
    const started = performance.now();
    const usage = {
      purpose: purpose.id,
      providerName: provider.name,
      modelName: model.displayName,
      fallbackFrom: fallback?.from,
      fallbackReason: fallback?.reason,
      conversationId: typeof task.conversationId === "string" ? task.conversationId : null,
    };
    try {
      const result = await (imaging ? adapter.generateImage : adapter.generate)(providerContext(provider, model), {
        ...task,
        onChunk,
        timeoutMs: prefs.timeoutSeconds * 1000,
      });
      const content = typeof result.content === "string" ? result.content.trim() : "";
      if (!content) {
        throw new AiError("INVALID_RESPONSE", `${model.displayName} returned an empty response.`);
      }
      record({
        ...usage,
        success: true,
        durationMs: performance.now() - started,
        inputTokens: result.inputTokens,
        outputTokens: result.outputTokens,
        costUsd: imaging ? (result.costUsd ?? null) : estimateCost(model, result.inputTokens, result.outputTokens),
      });
      if (model.availability !== "available") {
        repo.setModelAvailability(model.id, "available");
      }
      if (provider.status !== "connected") {
        repo.setProviderStatus(provider.id, "connected");
      }
      return {
        content,
        ...(result.image ? { image: result.image } : {}),
        model: model.modelId,
        displayName: model.displayName,
        provider: provider.name,
        inputTokens: result.inputTokens ?? null,
        outputTokens: result.outputTokens ?? null,
        fallbackUsed: Boolean(fallback),
      };
    } catch (error) {
      const failure = toAiError(error);
      if (failure.code === "CANCELLED") {
        throw failure;
      }
      // Images are billed per generation, so the same model is not retried automatically.
      const retrying = !imaging && attempt < prefs.retryAttempts && RETRYABLE_CODES.has(failure.code);
      record({
        ...usage,
        ...(retrying ? { fallbackFrom: undefined, fallbackReason: undefined } : {}),
        success: false,
        errorCode: failure.code,
        durationMs: performance.now() - started,
      });
      if (failure.code === "MODEL_NOT_FOUND") {
        repo.setModelAvailability(model.id, "unavailable");
      } else if (failure.code === "AUTH_FAILED" || failure.code === "PROVIDER_UNAVAILABLE") {
        repo.setProviderStatus(provider.id, "error", failure.message);
      }
      invalidateCheck(provider.id);
      if (!retrying) {
        throw failure;
      }
      console.warn(`[ai] retrying ${label(target)} after ${failure.code}`);
      task.onStatus?.(`${failure.message} Retrying…`);
      onChunk?.("", "");
      await delay(failure.code === "RATE_LIMITED" ? 1500 * (attempt + 1) : 400 * (attempt + 1), task.signal);
    }
  }
}

function autoCandidates(purpose, assignment, task) {
  const providers = new Map(repo.listProviders().map((p) => [p.id, p]));
  const candidates = repo
    .listModels()
    .map((model) => ({ model, provider: providers.get(model.providerId) }))
    .filter(
      ({ model, provider }) =>
        model.enabled &&
        model.availability === "available" &&
        provider?.enabled &&
        provider.status === "connected" &&
        supportsPurpose(purpose, model.capabilities) &&
        (!purpose.requires.includes("image") || Boolean(adapterFor(provider).generateImage))
    );
  return rankModels(candidates, {
    purpose: purpose.id,
    messages: task.messages,
    prompt: task.autoPrompt,
    usage: repo.listRecentUsage(),
    preferredId: assignment.primaryModelId,
  }).slice(0, AUTO_ATTEMPTS);
}

/** Auto mode picks the model itself, so any failure moves on to the next candidate. */
async function runAuto(ranked, purpose, task, prefs) {
  let fallback;
  for (const [index, target] of ranked.entries()) {
    const last = index === ranked.length - 1;
    try {
      return await execute(target, purpose, task, last ? prefs : { ...prefs, retryAttempts: 0 }, fallback);
    } catch (error) {
      const failure = toAiError(error);
      // A refused image prompt is not shopped around to other models.
      const refused = purpose.requires.includes("image") && failure.code === "INVALID_REQUEST";
      if (last || refused || failure.code === "CANCELLED") {
        throw failure;
      }
      fallback = { from: label(target), reason: failure.code };
      console.warn(`[ai] ${purpose.id}: auto switching from ${fallback.from} after ${failure.code}`);
      task.onStatus?.(`${failure.message} Trying ${ranked[index + 1].model.displayName}…`);
      if (prefs.streaming) {
        task.onChunk?.("", "");
      }
    }
  }
}

/**
 * Runs an AI task on the model assigned to `purposeId`, or the best fit when `task.auto` is set.
 * task: { messages: [{ role, content, images?: [{ mimeType, data }] }], temperature?, schema?, onChunk?, signal?, auto? }
 */
export async function runTask(purposeId, task) {
  const prefs = repo.getPreferences();
  try {
    const { purpose, assignment } = assignmentFor(purposeId);
    if (task.auto) {
      const ranked = autoCandidates(purpose, assignment, task);
      if (ranked.length) {
        return await runAuto(ranked, purpose, task, prefs);
      }
    }
    let primary = null;
    try {
      primary = resolveModel(assignment.primaryModelId, purpose);
      return await execute(primary, purpose, task, prefs);
    } catch (error) {
      const failure = toAiError(error);
      if (!prefs.autoFallback || !assignment.fallbackModelId || !FALLBACK_CODES.has(failure.code)) {
        throw failure;
      }
      const from = primary ? label(primary) : (repo.getModel(assignment.primaryModelId)?.displayName ?? "Primary model");
      console.warn(`[ai] ${purpose.id}: falling back from ${from} after ${failure.code}`);
      task.onStatus?.(`${failure.message} Trying the fallback model…`);
      if (prefs.streaming) {
        task.onChunk?.("", "");
      }
      try {
        const backup = resolveModel(assignment.fallbackModelId, purpose);
        return await execute(backup, purpose, task, prefs, { from, reason: failure.code });
      } catch (backupError) {
        const second = toAiError(backupError);
        if (second.code === "CANCELLED") {
          throw second;
        }
        throw new AiError(
          "FALLBACK_FAILED",
          `Primary and fallback models both failed. ${failure.message} Fallback: ${second.message}`,
          { primaryCode: failure.code, fallbackCode: second.code }
        );
      }
    }
  } catch (error) {
    const failure = toAiError(error);
    if (prefs.errorHandling === "concise" && failure.code !== "CANCELLED") {
      throw new AiError(failure.code, "The AI request could not be completed. Check AI Settings and try again.", failure.details);
    }
    if (failure.message.length > 280) {
      throw new AiError(failure.code, `${failure.message.slice(0, 277)}...`, failure.details);
    }
    throw failure;
  }
}

async function targetStatus(id, purpose, fresh) {
  let target;
  try {
    target = resolveModel(id, purpose);
  } catch (error) {
    const model = repo.getModel(id);
    return { connected: false, ready: false, code: error.code, message: error.message, model, provider: null, models: [] };
  }
  const check = await checkProvider(target.provider, { fresh });
  const adapter = adapterFor(target.provider);
  const ready = check.connected && check.models.some((m) => adapter.matches(m.modelId, target.model.modelId));
  let { code, message } = check;
  if (check.connected && !ready) {
    code = "MODEL_NOT_FOUND";
    message =
      target.provider.type === "ollama"
        ? `The model "${target.model.modelId}" is not installed. Run: ollama pull ${target.model.modelId}`
        : `${target.provider.name} does not list the model "${target.model.modelId}".`;
  }
  return { ...target, connected: check.connected, ready, code, message, models: check.models };
}

/** Whether a purpose can currently run, counting a usable fallback. Never throws. */
export async function purposeStatus(purposeId, { fresh = false } = {}) {
  let resolved;
  try {
    resolved = assignmentFor(purposeId);
  } catch (error) {
    return { connected: false, ready: false, code: error.code, message: error.message, model: null, provider: null, models: [] };
  }
  const { purpose, assignment } = resolved;
  const primary = await targetStatus(assignment.primaryModelId, purpose, fresh);
  if (primary.ready || !assignment.fallbackModelId || !repo.getPreferences().autoFallback || !FALLBACK_CODES.has(primary.code)) {
    return primary;
  }
  const backup = await targetStatus(assignment.fallbackModelId, purpose, fresh);
  return backup.ready ? { ...backup, usingFallback: true } : primary;
}

/** Sends one tiny request to confirm a registered model works. */
export async function testModel(id) {
  const model = typeof id === "string" ? repo.getModel(id) : null;
  if (!model) {
    throw new AiError("NOT_FOUND", "This model no longer exists.");
  }
  const provider = repo.getProvider(model.providerId);
  const started = performance.now();
  if (!model.capabilities.includes("text") && model.capabilities.includes("image")) {
    // Generating a test image would cost money, so only confirm the model is listed.
    const check = await checkProvider(provider, { fresh: true });
    const found = check.models.some((m) => adapterFor(provider).matches(m.modelId, model.modelId));
    return {
      ok: found,
      code: found ? null : (check.code ?? "MODEL_NOT_FOUND"),
      message: found ? "" : check.message || `${provider.name} does not list the model "${model.modelId}".`,
      durationMs: Math.round(performance.now() - started),
    };
  }
  try {
    await execute(
      { provider, model },
      { id: "test" },
      { messages: [{ role: "user", content: "Reply with OK." }] },
      { ...repo.getPreferences(), retryAttempts: 0, streaming: false }
    );
    return { ok: true, code: null, message: "", durationMs: Math.round(performance.now() - started) };
  } catch (error) {
    const failure = toAiError(error);
    return { ok: false, code: failure.code, message: failure.message, durationMs: Math.round(performance.now() - started) };
  }
}
