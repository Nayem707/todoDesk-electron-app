export class BgRemoveError extends Error {
  /**
   * @param {string} code
   * @param {string} message
   */
  constructor(code, message) {
    super(message);
    this.name = "BgRemoveError";
    this.code = code;
  }
}

/**
 * @param {unknown} error
 * @returns {{ code: string, message: string }}
 */
export function toBgRemoveError(error) {
  if (error instanceof BgRemoveError) {
    return { code: error.code, message: error.message };
  }
  if (error && typeof error === "object" && "name" in error && error.name === "AbortError") {
    return { code: "CANCELLED", message: "Background removal was cancelled." };
  }
  const message = error instanceof Error ? error.message : "Background removal failed.";
  return { code: "FAILED", message };
}
