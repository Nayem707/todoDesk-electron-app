import type { ClipboardFilter, ClipboardSort } from "../pages/clipboard/types/clipboard";
import type { AppView } from "./app";
import type { TodoListFilter, TodoScreen } from "../pages/todo/types/todo";

export type WebAnalyzeToolId = "webScanner" | "webAudit" | "traceroute" | "seoToolkit";

export interface AppSession {
  version: number;
  updatedAt: string | null;
  view: AppView;
  scroll: Partial<Record<AppView, number>>;
  todo: {
    screen: TodoScreen;
    projectId: string | null;
    listId: string | null;
    filter: TodoListFilter;
  };
  webAnalyze: { tool: WebAnalyzeToolId };
  webScanner: { url: string; pane: string };
  webAudit: { url: string; pane: string };
  traceroute: { url: string; pane: string };
  seoToolkit: { url: string; pane: string };
  scanner: { pane: string };
  clipboard: { search: string; filter: ClipboardFilter; sort: ClipboardSort };
  markdown: {
    screen: "editor" | "list";
    activeId: string | null;
    pane: "edit" | "preview";
    draft: string;
  };
  quiz: { view: string };
  assistant: { conversationId: string | null };
  bgRemove: {
    background: "transparent" | "white" | "black" | "color" | "image";
    color: string;
    previewMode: "original" | "result" | "sideBySide" | "slider";
  };
}

export type SessionPatch = {
  [K in keyof AppSession]?: AppSession[K] extends object
    ? Partial<AppSession[K]> | AppSession[K]
    : AppSession[K];
};
