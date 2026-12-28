/** A user-safe AI failure. `code` drives retry and fallback decisions. */
export class AiError extends Error {
  constructor(code, message, details) {
    super(message);
    this.name = "AiError";
    this.code = code;
    this.details = details;
  }
}

export const RETRYABLE_CODES = new Set(["PROVIDER_UNAVAILABLE", "RATE_LIMITED", "INVALID_RESPONSE"]);

/** Configuration mistakes (bad key, bad endpoint, invalid request) are surfaced instead of masked. */
export const FALLBACK_CODES = new Set([
  "PROVIDER_UNAVAILABLE",
  "TIMEOUT",
  "RATE_LIMITED",
  "INVALID_RESPONSE",
  "MODEL_NOT_FOUND",
  "UNSUPPORTED_CAPABILITY",
  "MODEL_DISABLED",
]);

export function toAiError(error) {
  if (error instanceof AiError) {
    return error;
  }
  console.error("[ai] unexpected failure", error?.name, error?.message);
  return new AiError("AI_FAILED", "The AI request failed. Try again.");
}

export const invalid = (message) => new AiError("INVALID_CONFIG", message);
