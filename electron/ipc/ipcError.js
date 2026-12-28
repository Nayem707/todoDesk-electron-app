/**
 * Safe, structured IPC failures. Messages that reach the renderer are user-facing only:
 * no stacks, credentials, filesystem internals, or raw exception objects.
 */

export const IPC_ERROR_CATEGORIES = [
  "validation",
  "not_found",
  "unauthorized",
  "database",
  "network",
  "internal",
];

const DEFAULT_MESSAGES = {
  validation: "That request is not valid.",
  not_found: "The requested item was not found.",
  unauthorized: "Request rejected.",
  database: "Could not access local storage. Try again.",
  network: "A network request failed. Try again.",
  internal: "Something went wrong. Please try again.",
};

const TRUSTED_ERROR_NAMES = new Set([
  "QuizError",
  "OllamaError",
  "AiError",
  "BgRemoveError",
  "ScannerError",
  "WebAnalyzeError",
  "IpcError",
]);

export class IpcError extends Error {
  /**
   * @param {string} code
   * @param {string} message
   * @param {string} [category]
   * @param {Record<string, string | number | boolean | null>} [details]
   */
  constructor(code, message, category = "internal", details) {
    super(message);
    this.name = "IpcError";
    this.code = code;
    this.category = category;
    this.details = details;
  }
}

function asRecord(error) {
  return error && typeof error === "object" ? error : null;
}

function rawCode(error) {
  const record = asRecord(error);
  return typeof record?.code === "string" && record.code.trim() ? record.code.trim().slice(0, 80) : "";
}

function rawMessage(error) {
  if (error instanceof Error && error.message) {
    return error.message;
  }
  if (typeof error === "string") {
    return error;
  }
  const record = asRecord(error);
  return typeof record?.message === "string" ? record.message : "";
}

/** Drop internals even when a handler accidentally throws a raw exception. */
export function sanitizeIpcMessage(message, fallback) {
  const text = typeof message === "string" ? message.trim() : "";
  if (!text) {
    return fallback;
  }
  if (
    /\n\s+at\s+/.test(text) ||
    /SQLITE_/i.test(text) ||
    /\b(password|passwd|credential|secret|api[_-]?key|authorization|bearer)\b/i.test(text) ||
    /[A-Za-z]:\\[^\s]+/.test(text) ||
    /(?:^|[\s"'`])\/(?:Users|home|var|etc|usr|opt)\//.test(text) ||
    text.length > 280
  ) {
    return fallback;
  }
  return text;
}

export function categorizeIpcCode(code, message = "") {
  const value = `${code} ${message}`.toLowerCase();
  if (
    code === "UNAUTHORIZED" ||
    code === "REQUEST_REJECTED" ||
    /request rejected|unauthorized|forbidden/.test(value)
  ) {
    return "unauthorized";
  }
  if (code === "NOT_FOUND" || /not found|no longer exists/.test(value)) {
    return "not_found";
  }
  if (
    code === "DATABASE_ERROR" ||
    /database|sqlite|could not access the local/.test(value)
  ) {
    return "database";
  }
  if (
    /^(OLLAMA_|MODEL_|NO_MODELS|NETWORK|TIMEOUT|UNREACHABLE|SSL_ERROR|FETCH|PROVIDER_|RATE_LIMITED|FALLBACK_)/.test(code) ||
    /ollama|network|timed out|unreachable|econnrefused|fetch failed/.test(value)
  ) {
    return "network";
  }
  if (
    /^(INVALID|BUSY|CANCELLED)/.test(code) ||
    /invalid|required|must be|not valid|already being|cancelled/.test(value)
  ) {
    return "validation";
  }
  return "internal";
}

function inferCode(error, category) {
  const existing = rawCode(error);
  if (existing) {
    return existing;
  }
  if (error?.name === "AbortError") {
    return "CANCELLED";
  }
  switch (category) {
    case "unauthorized":
      return "UNAUTHORIZED";
    case "not_found":
      return "NOT_FOUND";
    case "database":
      return "DATABASE_ERROR";
    case "network":
      return "NETWORK_ERROR";
    case "validation":
      return "VALIDATION_ERROR";
    default:
      return "INTERNAL_ERROR";
  }
}

function safeDetails(details) {
  if (!details || typeof details !== "object" || Array.isArray(details)) {
    return undefined;
  }
  const next = {};
  for (const [key, value] of Object.entries(details)) {
    if (!/^[a-zA-Z][a-zA-Z0-9_]{0,40}$/.test(key)) {
      continue;
    }
    if (/password|secret|token|credential|key/i.test(key)) {
      continue;
    }
    if (value === null || typeof value === "boolean" || typeof value === "number") {
      next[key] = value;
    } else if (typeof value === "string" && value.length <= 80 && !/[A-Za-z]:\\|\/Users\//.test(value)) {
      next[key] = value;
    }
  }
  return Object.keys(next).length > 0 ? next : undefined;
}

/**
 * @param {unknown} error
 * @param {string} [fallbackMessage]
 */
export function toIpcError(error, fallbackMessage) {
  if (error instanceof IpcError) {
    const category = IPC_ERROR_CATEGORIES.includes(error.category) ? error.category : "internal";
    const fallback = fallbackMessage || DEFAULT_MESSAGES[category];
    return {
      code: error.code || inferCode(error, category),
      message: sanitizeIpcMessage(error.message, fallback),
      category,
      details: safeDetails(error.details),
    };
  }

  const message = rawMessage(error);
  const code = rawCode(error);
  const category = categorizeIpcCode(code, message);
  const fallback = fallbackMessage || DEFAULT_MESSAGES[category];
  const trusted = TRUSTED_ERROR_NAMES.has(error?.name);
  const safeMessage = trusted
    ? sanitizeIpcMessage(message, fallback) || fallback
    : sanitizeIpcMessage(message, fallback);

  return {
    code: inferCode(error, category),
    message: safeMessage || fallback,
    category,
    details: safeDetails(asRecord(error)?.details),
  };
}

/**
 * IPC failure payload. `error` stays a string so existing renderer code keeps working;
 * `code`, `category` and `details` carry the structured fields.
 * @param {unknown} error
 * @param {string} [fallbackMessage]
 */
export function ipcFailure(error, fallbackMessage) {
  const safe = toIpcError(error, fallbackMessage);
  const payload = {
    ok: false,
    error: safe.message,
    code: safe.code,
    category: safe.category,
  };
  if (safe.details) {
    payload.details = safe.details;
  }
  return payload;
}

export function unauthorizedFailure() {
  return ipcFailure(new IpcError("UNAUTHORIZED", "Request rejected.", "unauthorized"));
}
