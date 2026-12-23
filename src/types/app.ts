export type AppView =
  | "todo"
  | "clipboard"
  | "markdown"
  | "assistant"
  | "webAnalyze"
  | "scanner"
  | "bgRemove"
  | "quiz"
  | "settings";

export type IpcErrorCategory =
  | "validation"
  | "not_found"
  | "unauthorized"
  | "database"
  | "network"
  | "internal";

export interface IpcErrorInfo {
  code: string;
  message: string;
  category: IpcErrorCategory;
  details?: Record<string, string | number | boolean | null>;
}

export interface IpcResult<T> {
  ok: boolean;
  data?: T;
  /** Failure message. Kept as a string for existing IPC consumers. */
  error?: string;
  code?: string;
  category?: IpcErrorCategory;
  details?: IpcErrorInfo["details"];
}
