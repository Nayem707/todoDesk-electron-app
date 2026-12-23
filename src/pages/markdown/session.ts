import { patchAppSession } from "../../session/sessionClient";

export type MarkdownPane = "edit" | "preview";
export type MarkdownScreen = "editor" | "list";

export const markdownSession = {
  draft: "",
  draftId: null as string | null,
  screen: "editor" as MarkdownScreen,
  pane: "edit" as MarkdownPane,
};

export function persistMarkdown() {
  patchAppSession({
    markdown: {
      screen: markdownSession.screen,
      activeId: markdownSession.draftId,
      pane: markdownSession.pane,
      draft: markdownSession.draft,
    },
  });
}

export function restoreMarkdownSession(input?: {
  screen?: string;
  activeId?: string | null;
  pane?: string;
  draft?: string;
} | null) {
  if (input?.screen === "editor" || input?.screen === "list") {
    markdownSession.screen = input.screen;
  }
  if (input?.pane === "edit" || input?.pane === "preview") {
    markdownSession.pane = input.pane;
  }
  if (typeof input?.draft === "string") {
    markdownSession.draft = input.draft;
  }
  if (input?.activeId === null || typeof input?.activeId === "string") {
    markdownSession.draftId = input.activeId;
  }
}
