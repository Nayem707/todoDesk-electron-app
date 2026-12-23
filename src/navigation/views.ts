import type { AppView } from "../types/app";

/** Canonical view ids. Adding a module starts with an entry here. */
export const APP_VIEWS = [
  "todo",
  "clipboard",
  "markdown",
  "assistant",
  "webAnalyze",
  "scanner",
  "bgRemove",
  "quiz",
  "settings",
] as const satisfies readonly AppView[];

export const DEFAULT_VIEW: AppView = "todo";

export function isAppView(value: unknown): value is AppView {
  return typeof value === "string" && (APP_VIEWS as readonly string[]).includes(value);
}
