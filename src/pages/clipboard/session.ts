import type { ClipboardFilter, ClipboardSort } from "./types/clipboard";

export const clipboardUi = {
  search: "",
  filter: "all" as ClipboardFilter,
  sort: "lastCopiedDesc" as ClipboardSort,
};

export function restoreClipboardSession(input?: {
  search?: string;
  filter?: string;
  sort?: string;
} | null) {
  if (typeof input?.search === "string") {
    clipboardUi.search = input.search;
  }
  if (input?.filter === "all" || input?.filter === "pinned") {
    clipboardUi.filter = input.filter;
  }
  if (
    input?.sort === "lastCopiedDesc" ||
    input?.sort === "lastCopiedAsc" ||
    input?.sort === "copyCountDesc" ||
    input?.sort === "copyCountAsc"
  ) {
    clipboardUi.sort = input.sort;
  }
}
