export class ScannerError extends Error {
  /**
   * @param {string} code
   * @param {string} message
   */
  constructor(code, message) {
    super(message);
    this.name = "ScannerError";
    this.code = code;
  }
}

/**
 * @param {unknown} error
 * @returns {ScannerError}
 */
export function toScannerError(error) {
  if (error instanceof ScannerError) {
    return error;
  }
  if (error && typeof error === "object" && "name" in error && error.name === "AbortError") {
    return new ScannerError("CANCELLED", "The scan was cancelled.");
  }
  const message = error instanceof Error ? error.message : "The scan failed.";
  return new ScannerError("SCAN_FAILED", message);
}
