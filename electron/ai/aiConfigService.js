import * as repo from "../database/aiRegistryRepository.js";
import { adapterFor } from "./adapters/index.js";
import { CAPABILITIES, PROVIDER_TYPES, PURPOSES, providerType, purposeById, supportsPurpose } from "./aiCatalog.js";
import { AiError, invalid, toAiError } from "./aiErrors.js";
import * as keys from "./credentialStore.js";

const LOOPBACK = new Set(["localhost", "127.0.0.1", "[::1]"]);
const LOCAL_CACHE_MS = 5_000;
const CLOUD_CACHE_MS = 60_000;
const DESCRIBE_LIMIT = 20;

/** providerId -> { at, promise } */
const checks = new Map();

function object(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw invalid("Invalid request.");
  }
  return input;
}

function text(value, label, max = 120) {
  const result = typeof value === "string" ? value.trim() : "";
  if (!result) {
    throw invalid(`${label} is required.`);
  }
  if (result.length > max) {
    throw invalid(`${label} must be ${max} characters or fewer.`);
  }
  return result;
}

function integer(value, label, min, max) {
  const n = Number(value);
  if (!Number.isInteger(n) || n < min || n > max) {
    throw invalid(`${label} must be a whole number from ${min} to ${max}.`);
  }
  return n;
}

function requireProvider(id) {
  const provider = typeof id === "string" ? repo.getProvider(id) : null;
  if (!provider) {
    throw new AiError("NOT_FOUND", "This provider no longer exists.");
  }
  return provider;
}

function requireModel(id) {
  const model = typeof id === "string" ? repo.getModel(id) : null;
  if (!model) {
    throw new AiError("NOT_FOUND", "This model no longer exists.");
  }
  return model;
}

function requirePurpose(id) {
  const purpose = purposeById(id);
  if (!purpose) {
    throw invalid("Unknown AI purpose.");
  }
  return purpose;
}

const publicProvider = (provider) => ({ ...provider, hasApiKey: keys.hasKey(provider.id) });

/** Main-process only: the provider together with its decrypted key. */
export function providerContext(provider, model) {
  const apiKey = keys.readKey(provider.id);
  if (!apiKey && providerType(provider.type).key === "required") {
    throw new AiError("AUTH_FAILED", `${provider.name} needs a key. Add one in AI Settings.`);
  }
  return { provider, model, apiKey };
}

/** The saved assignment, or a default one for `autoAssign` purposes that have no model yet. */
export function assignmentOf(purposeId) {
  const saved = repo.getAssignment(purposeId);
  const purpose = purposeById(purposeId);
  if (saved?.primaryModelId || !purpose?.autoAssign) {
    return saved;
  }
  const usable = (model) => {
    const provider = model && repo.getProvider(model.providerId);
    return (
      model?.enabled &&
      model.availability !== "unavailable" &&
      provider?.enabled &&
      supportsPurpose(purpose, model.capabilities) &&
      (!purpose.requires.includes("image") || Boolean(adapterFor(provider).generateImage))
    );
  };
  const general = repo.getAssignment("assistant");
  const inherited = general?.enabled ? repo.getModel(general.primaryModelId) : null;
  const model = usable(inherited) ? inherited : repo.listModels().find(usable);
  if (!model) {
    return saved;
  }
  return {
    purpose: purpose.id,
    primaryModelId: model.id,
    fallbackModelId: model === inherited ? general.fallbackModelId : null,
    enabled: true,
  };
}

const PREFERRED_IMAGE_MODELS = [/nano-banana-3/, /flash-lite-image/, /flash-image/, /gpt-image.*mini/, /gpt-image/];

/** Registers one image model per provider the first time Image Generation is opened. */
export async function ensureImageModels() {
  const hasImageModel = () => repo.listModels().some((m) => m.capabilities.includes("image"));
  if (hasImageModel()) {
    return;
  }
  const rank = (id) => {
    const index = PREFERRED_IMAGE_MODELS.findIndex((pattern) => pattern.test(id));
    return index < 0 ? PREFERRED_IMAGE_MODELS.length : index;
  };
  const providers = repo
    .listProviders()
    .filter((p) => p.enabled && ["gemini", "openrouter", "openai"].includes(p.type));
  const picks = await Promise.all(
    providers.map(async (provider) => {
      const { models } = await checkProvider(provider);
      const [best] = models
        .filter((m) => m.capabilities.includes("image"))
        .sort((a, b) => rank(a.modelId) - rank(b.modelId) || b.modelId.localeCompare(a.modelId));
      return best && { provider, best };
    })
  );
  // Another status check may have finished first.
  if (hasImageModel()) {
    return;
  }
  for (const pick of picks.filter(Boolean)) {
    const { provider, best } = pick;
    const taken = repo.listModels().some((m) => m.providerId === provider.id && m.modelId === best.modelId);
    if (repo.getProvider(provider.id) && !taken) {
      repo.insertModel({
        providerId: provider.id,
        modelId: best.modelId,
        displayName: best.displayName.slice(0, 120),
        capabilities: ["image"],
        enabled: true,
        contextWindow: best.contextWindow,
        metadata: best.metadata,
        availability: "available",
      });
    }
  }
}

export function getSnapshot() {
  return {
    providerTypes: PROVIDER_TYPES,
    capabilities: CAPABILITIES,
    purposes: PURPOSES.map((purpose) => ({
      ...purpose,
      anyOf: purpose.anyOf ?? [],
      assignment: assignmentOf(purpose.id) ?? {
        purpose: purpose.id,
        primaryModelId: null,
        fallbackModelId: null,
        enabled: false,
      },
    })),
    providers: repo.listProviders().map(publicProvider),
    models: repo.listModels(),
    preferences: repo.getPreferences(),
  };
}

function normalizeUrl(value, spec) {
  const raw = typeof value === "string" && value.trim() ? value.trim() : spec.defaultUrl;
  let url;
  try {
    url = new URL(raw);
  } catch {
    throw new AiError("INVALID_ENDPOINT", "Enter a valid base URL.");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new AiError("INVALID_ENDPOINT", "The base URL must start with http:// or https://.");
  }
  if (url.username || url.password || url.search || url.hash) {
    throw new AiError("INVALID_ENDPOINT", "The base URL cannot include a login, query, or fragment.");
  }
  if (spec.category === "cloud" && url.protocol !== "https:" && !LOOPBACK.has(url.hostname)) {
    throw new AiError("INVALID_ENDPOINT", "Cloud providers must use an https:// base URL.");
  }
  if (spec.type === "ollama") {
    return url.origin;
  }
  return `${url.origin}${url.pathname}`.replace(/\/+$/, "");
}

function normalizeOptions(input, spec) {
  const source = input && typeof input === "object" ? input : {};
  const config = {};
  for (const option of spec.options) {
    const value = source[option.key];
    if (value === undefined || value === null || value === "") {
      continue;
    }
    if (option.kind === "number") {
      config[option.key] = integer(value, option.label, option.min, option.max);
    } else {
      const result = text(value, option.label, 100);
      if (!/^[\x20-\x7e]+$/.test(result)) {
        throw invalid(`${option.label} contains unsupported characters.`);
      }
      config[option.key] = result;
    }
  }
  return config;
}

function normalizeKey(value) {
  if (value === undefined || value === null || value === "") {
    return "";
  }
  const key = typeof value === "string" ? value.trim() : "";
  if (!key || key.length > 1000 || !/^[\x21-\x7e]+$/.test(key)) {
    throw invalid("That key is not valid.");
  }
  return key;
}

export function saveProvider(input) {
  const data = object(input);
  const existing = data.id ? requireProvider(data.id) : null;
  const spec = providerType(data.type ?? existing?.type);
  if (!spec) {
    throw invalid("Choose a provider type.");
  }
  const name = text(data.name ?? existing?.name, "Provider name", 60);
  const baseUrl = normalizeUrl(data.baseUrl ?? existing?.baseUrl, spec);
  const others = repo.listProviders().filter((p) => p.id !== existing?.id);
  if (others.some((p) => p.name.toLowerCase() === name.toLowerCase())) {
    throw invalid("A provider with that name already exists.");
  }
  if (others.some((p) => p.type === spec.type && p.baseUrl === baseUrl)) {
    throw invalid("That provider endpoint is already registered.");
  }
  const key = normalizeKey(data.apiKey);
  // A stored key is never carried over to a different host or provider type.
  const moved = existing && (existing.type !== spec.type || new URL(existing.baseUrl).origin !== new URL(baseUrl).origin);
  const keepsKey = existing && !moved && !data.clearApiKey && keys.hasKey(existing.id);
  if (spec.key === "required" && !key && !keepsKey) {
    throw invalid(moved ? "Enter the key again after changing the provider address." : "Enter a key for this provider.");
  }
  const next = {
    name,
    type: spec.type,
    baseUrl,
    enabled: data.enabled === undefined ? (existing?.enabled ?? true) : data.enabled === true,
    config: normalizeOptions(data.config ?? existing?.config, spec),
  };

  if (!existing) {
    const created = repo.insertProvider(next);
    if (key) {
      try {
        keys.saveKey(created.id, key);
      } catch (error) {
        repo.deleteProvider(created.id);
        throw error;
      }
    }
    return publicProvider(created);
  }
  if (key) {
    keys.saveKey(existing.id, key);
  } else if (!keepsKey) {
    keys.deleteKey(existing.id);
  }
  repo.updateProvider(existing.id, next);
  if (key || data.clearApiKey || existing.baseUrl !== baseUrl || existing.type !== spec.type) {
    repo.setProviderStatus(existing.id, "unknown");
    repo.resetAvailability(existing.id);
  }
  checks.delete(existing.id);
  return publicProvider(repo.getProvider(existing.id));
}

export function deleteProvider(id) {
  requireProvider(id);
  repo.deleteProvider(id);
  keys.deleteKey(id);
  checks.delete(id);
  return { id };
}

function normalizeMetadata(input, base = {}) {
  const source = input && typeof input === "object" ? input : {};
  const metadata = { ...base };
  for (const field of ["inputPrice", "outputPrice"]) {
    if (!(field in source)) {
      continue;
    }
    const value = source[field];
    if (value === null || value === "") {
      delete metadata[field];
      continue;
    }
    const price = Number(value);
    if (!Number.isFinite(price) || price < 0 || price > 10_000) {
      throw invalid("Prices must be a positive number.");
    }
    metadata[field] = price;
  }
  return metadata;
}

export function saveModel(input) {
  const data = object(input);
  const existing = data.id ? requireModel(data.id) : null;
  const provider = requireProvider(existing?.providerId ?? data.providerId);
  const modelId = text(data.modelId ?? existing?.modelId, "Model ID", 200);
  if (!/^[\w.\-:/@+]+$/.test(modelId)) {
    throw invalid("That model ID is not valid.");
  }
  const adapter = adapterFor(provider);
  if (repo.listModels().some((m) => m.providerId === provider.id && m.id !== existing?.id && adapter.matches(m.modelId, modelId))) {
    throw invalid("That model is already registered for this provider.");
  }
  const capabilities = data.capabilities ?? existing?.capabilities ?? ["text"];
  if (!Array.isArray(capabilities) || !capabilities.length || !capabilities.every((c) => CAPABILITIES.includes(c))) {
    throw invalid("Choose at least one capability.");
  }
  const context = data.contextWindow === undefined ? existing?.contextWindow : data.contextWindow;
  const next = {
    providerId: provider.id,
    modelId,
    displayName: text(data.displayName || existing?.displayName || modelId, "Display name", 120),
    capabilities: [...new Set(capabilities)],
    enabled: data.enabled === undefined ? (existing?.enabled ?? true) : data.enabled === true,
    contextWindow: context === null || context === undefined || context === "" ? null : integer(context, "Context window", 1, 100_000_000),
    metadata: normalizeMetadata(data.metadata, existing?.metadata),
    availability: existing?.modelId === modelId ? existing.availability : "unknown",
  };
  if (existing) {
    for (const assignment of repo.listAssignments()) {
      const purpose = purposeById(assignment.purpose);
      const used = assignment.primaryModelId === existing.id || assignment.fallbackModelId === existing.id;
      if (used && purpose && !supportsPurpose(purpose, next.capabilities)) {
        throw new AiError("UNSUPPORTED_CAPABILITY", `This model is assigned to ${purpose.label}, which needs the capability you removed.`);
      }
    }
    return repo.updateModel(existing.id, next);
  }
  return repo.insertModel(next);
}

export function deleteModel(id) {
  requireModel(id);
  repo.deleteModel(id);
  return { id };
}

async function probe(provider) {
  const adapter = adapterFor(provider);
  const registered = repo.listModels().filter((m) => m.providerId === provider.id);
  try {
    const listed = (await adapter.listModels(providerContext(provider))).filter((m) => m.modelId);
    repo.setProviderStatus(provider.id, "connected");
    for (const model of registered) {
      const found = listed.some((item) => adapter.matches(item.modelId, model.modelId));
      repo.setModelAvailability(model.id, found ? "available" : "unavailable");
    }
    return { connected: true, code: null, message: "", models: listed };
  } catch (error) {
    const failure = toAiError(error);
    repo.setProviderStatus(provider.id, "error", failure.message);
    return { connected: false, code: failure.code, message: failure.message, models: [] };
  }
}

/** Cached so the Assistant's status polling does not hammer cloud APIs. */
export function checkProvider(provider, { fresh = false } = {}) {
  const cached = checks.get(provider.id);
  const ttl = providerType(provider.type).category === "local" ? LOCAL_CACHE_MS : CLOUD_CACHE_MS;
  if (!fresh && cached && Date.now() - cached.at < ttl) {
    return cached.promise;
  }
  const promise = probe(provider);
  checks.set(provider.id, { at: Date.now(), promise });
  return promise;
}

export function invalidateCheck(providerId) {
  checks.delete(providerId);
}

export async function testProvider(id) {
  const provider = requireProvider(id);
  const result = await checkProvider(provider, { fresh: true });
  return {
    connected: result.connected,
    code: result.code,
    message: result.message,
    modelCount: result.models.length,
  };
}

const canServe = (adapter, item) =>
  item.capabilities.length > 0 && (Boolean(adapter.generateImage) || !item.capabilities.includes("image"));

export async function discoverModels(id) {
  const provider = requireProvider(id);
  const result = await checkProvider(provider, { fresh: true });
  if (!result.connected) {
    throw new AiError(result.code, result.message);
  }
  const adapter = adapterFor(provider);
  const registered = repo.listModels().filter((m) => m.providerId === provider.id);
  let fresh = result.models.filter((item) => !registered.some((m) => adapter.matches(item.modelId, m.modelId)));
  if (adapter.describeModel) {
    const ctx = providerContext(provider);
    fresh = await Promise.all(
      fresh.map((item, index) => (index < DESCRIBE_LIMIT ? adapter.describeModel(ctx, item) : item))
    );
  }
  return fresh.filter((item) => canServe(adapter, item)).sort((a, b) => a.modelId.localeCompare(b.modelId));
}

/** Lists models for unsaved provider settings without storing anything. */
export async function previewModels(input) {
  const data = object(input);
  const existing = data.id ? requireProvider(data.id) : null;
  const spec = providerType(data.type ?? existing?.type);
  if (!spec) {
    throw invalid("Choose a provider type.");
  }
  const baseUrl = normalizeUrl(data.baseUrl ?? existing?.baseUrl, spec);
  const provider = {
    id: existing?.id ?? "",
    name: typeof data.name === "string" && data.name.trim() ? data.name.trim().slice(0, 60) : spec.label,
    type: spec.type,
    baseUrl,
    config: normalizeOptions(data.config ?? existing?.config, spec),
  };
  const sameHost = existing && existing.type === spec.type && new URL(existing.baseUrl).origin === new URL(baseUrl).origin;
  const apiKey = normalizeKey(data.apiKey) || (sameHost && !data.clearApiKey ? keys.readKey(existing.id) : "");
  if (!apiKey && spec.key === "required") {
    throw new AiError("AUTH_FAILED", "Enter a key to load models.");
  }
  const adapter = adapterFor(provider);
  let listed;
  try {
    listed = await adapter.listModels({ provider, apiKey });
  } catch (error) {
    const failure = toAiError(error);
    throw new AiError(failure.code, failure.code === "AUTH_FAILED" ? `${provider.name} rejected this key.` : failure.message);
  }
  const registered = existing ? repo.listModels().filter((m) => m.providerId === existing.id) : [];
  return listed
    .filter((item) => item.modelId && canServe(adapter, item) && !registered.some((m) => adapter.matches(item.modelId, m.modelId)))
    .sort((a, b) => a.modelId.localeCompare(b.modelId));
}

export async function addDiscoveredModels(providerId, modelIds) {
  const provider = requireProvider(providerId);
  if (!Array.isArray(modelIds) || modelIds.length > 100) {
    throw invalid("Choose up to 100 models.");
  }
  const adapter = adapterFor(provider);
  const result = await checkProvider(provider);
  const ctx = providerContext(provider);
  const added = [];
  for (const modelId of new Set(modelIds)) {
    let item = result.models.find((m) => m.modelId === modelId);
    if (!item || repo.listModels().some((m) => m.providerId === provider.id && adapter.matches(m.modelId, item.modelId))) {
      continue;
    }
    if (adapter.describeModel) {
      item = await adapter.describeModel(ctx, item);
    }
    if (!canServe(adapter, item)) {
      continue;
    }
    added.push(
      repo.insertModel({
        providerId: provider.id,
        modelId: item.modelId,
        displayName: item.displayName.slice(0, 120),
        capabilities: item.capabilities,
        enabled: true,
        contextWindow: item.contextWindow,
        metadata: item.metadata,
        availability: "available",
      })
    );
  }
  return added;
}

/** Resolves a model and its provider, or throws why it cannot serve `purpose`. */
export function resolveModel(id, purpose) {
  const model = id ? repo.getModel(id) : null;
  if (!model) {
    throw new AiError("MODEL_NOT_FOUND", `No model is assigned to ${purpose.label}. Choose one in AI Settings.`);
  }
  const provider = repo.getProvider(model.providerId);
  if (!model.enabled || !provider.enabled) {
    throw new AiError("MODEL_DISABLED", `${model.displayName} is disabled. Enable it in AI Settings.`);
  }
  if (!supportsPurpose(purpose, model.capabilities) || (purpose.requires.includes("image") && !adapterFor(provider).generateImage)) {
    throw new AiError("UNSUPPORTED_CAPABILITY", `${model.displayName} does not support ${purpose.label}.`);
  }
  return { model, provider };
}

export function saveAssignment(purposeId, input) {
  const purpose = requirePurpose(purposeId);
  const data = object(input);
  const current = assignmentOf(purpose.id) ?? { primaryModelId: null, fallbackModelId: null, enabled: false };
  const primaryModelId = "primaryModelId" in data ? data.primaryModelId || null : current.primaryModelId;
  const fallbackModelId = "fallbackModelId" in data ? data.fallbackModelId || null : current.fallbackModelId;
  const enabled = data.enabled === undefined ? current.enabled : data.enabled === true;

  if (enabled && !primaryModelId) {
    throw invalid(`Choose a primary model for ${purpose.label}.`);
  }
  if (fallbackModelId && !primaryModelId) {
    throw invalid("Choose a primary model before adding a fallback.");
  }
  if (fallbackModelId && fallbackModelId === primaryModelId) {
    throw invalid("The fallback must be a different model from the primary.");
  }
  const check = (id) => {
    const { model } = resolveModel(id, purpose);
    if (model.availability === "unavailable") {
      throw new AiError("MODEL_NOT_FOUND", `${model.displayName} is unavailable on its provider.`);
    }
  };
  if (primaryModelId && (primaryModelId !== current.primaryModelId || (enabled && !current.enabled))) {
    check(primaryModelId);
  }
  if (fallbackModelId && fallbackModelId !== current.fallbackModelId) {
    check(fallbackModelId);
  }
  return repo.saveAssignment({ purpose: purpose.id, primaryModelId, fallbackModelId, enabled });
}

export function savePreferences(input) {
  const data = object(input);
  const current = repo.getPreferences();
  const flag = (key) => (data[key] === undefined ? current[key] : data[key] === true);
  const errorHandling = data.errorHandling ?? current.errorHandling;
  if (errorHandling !== "detailed" && errorHandling !== "concise") {
    throw invalid("Unknown error handling option.");
  }
  return repo.savePreferences({
    autoFallback: flag("autoFallback"),
    timeoutSeconds: integer(data.timeoutSeconds ?? current.timeoutSeconds, "Timeout", 5, 900),
    retryAttempts: integer(data.retryAttempts ?? current.retryAttempts, "Retry attempts", 0, 5),
    streaming: flag("streaming"),
    persistConversations: flag("persistConversations"),
    errorHandling,
  });
}

export const getUsage = () => repo.getUsage();

export function clearUsage() {
  repo.clearUsage();
  return { cleared: true };
}
