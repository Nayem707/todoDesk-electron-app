import type { IpcErrorCategory, IpcErrorInfo, IpcResult } from "../types/app";

const CATEGORIES = new Set<IpcErrorCategory>([
  "validation",
  "not_found",
  "unauthorized",
  "database",
  "network",
  "internal",
]);

export class AppError extends Error {
  readonly cause?: unknown;
  readonly code: string;
  readonly category: IpcErrorCategory;
  readonly details?: IpcErrorInfo["details"];

  constructor(message: string, cause?: unknown) {
    super(message);
    this.name = "AppError";
    this.cause = cause;
    const info = readIpcFailure(cause);
    this.code = info.code;
    this.category = info.category;
    this.details = info.details;
  }
}

function isCategory(value: unknown): value is IpcErrorCategory {
  return typeof value === "string" && CATEGORIES.has(value as IpcErrorCategory);
}

/** Accept both the structured failure fields and the older `{ error: string }` shape. */
export function readIpcFailure(result: unknown): IpcErrorInfo {
  if (!result || typeof result !== "object") {
    return { code: "INTERNAL_ERROR", message: "Something went wrong. Please try again.", category: "internal" };
  }
  const record = result as IpcResult<unknown> & { error?: unknown };
  let message = "Something went wrong. Please try again.";
  let code = typeof record.code === "string" && record.code ? record.code : "";
  let category = isCategory(record.category) ? record.category : undefined;
  let details = record.details;

  if (typeof record.error === "string" && record.error) {
    message = record.error;
  } else if (record.error && typeof record.error === "object") {
    const nested = record.error as Partial<IpcErrorInfo>;
    if (typeof nested.message === "string" && nested.message) {
      message = nested.message;
    }
    if (typeof nested.code === "string" && nested.code) {
      code = nested.code;
    }
    if (isCategory(nested.category)) {
      category = nested.category;
    }
    if (nested.details) {
      details = nested.details;
    }
  }

  return {
    code: code || "INTERNAL_ERROR",
    message,
    category: category ?? "internal",
    details,
  };
}

export async function unwrap<T>(promise: Promise<IpcResult<T>>): Promise<T> {
  const result = await promise;
  if (!result?.ok || result.data === undefined) {
    const info = readIpcFailure(result);
    console.error("[IPC]", info.code, info.message);
    throw new AppError(info.message, result);
  }
  return result.data;
}

export function getErrorMessage(error: unknown, fallback = "Something went wrong.") {
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return fallback;
}

export function getErrorCode(error: unknown, fallback = "INTERNAL_ERROR") {
  if (error instanceof AppError && error.code) {
    return error.code;
  }
  if (error && typeof error === "object" && "code" in error && typeof error.code === "string" && error.code) {
    return error.code;
  }
  return fallback;
}

export function getErrorCategory(error: unknown, fallback: IpcErrorCategory = "internal"): IpcErrorCategory {
  if (error instanceof AppError) {
    return error.category;
  }
  return fallback;
}
