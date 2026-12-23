import { unwrap } from "../../../utils/errors";

function api() {
  if (!window.markdownAPI) {
    throw new Error("Markdown API is unavailable. Restart the application.");
  }
  return window.markdownAPI;
}

export const markdownService = {
  getAll: () => unwrap(api().getDocuments()),
  getById: (id: string) => unwrap(api().getDocument(id)),
  save: (input: { id?: string | null; content: string }) => unwrap(api().saveDocument(input)),
  remove: (id: string) => unwrap(api().deleteDocument(id)),
};

export function previewMarkdownContent(content: string, max = 120) {
  const compact = content.replace(/\s+/g, " ").trim();
  if (compact.length <= max) {
    return compact;
  }
  return `${compact.slice(0, max)}…`;
}

export function toMarkdownSummary(document: {
  id: string;
  title: string;
  content: string;
  createdAt: string;
  updatedAt: string;
}) {
  return {
    id: document.id,
    title: document.title,
    preview: previewMarkdownContent(document.content, 220),
    createdAt: document.createdAt,
    updatedAt: document.updatedAt,
  };
}
