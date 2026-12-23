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

export interface IpcResult<T> {
  ok: boolean;
  data?: T;
  error?: string;
}
