export interface ClipboardItem {
  id: string;
  content: string;
  isPinned: boolean;
  createdAt: string;
  updatedAt: string;
  copyCount: number;
  lastCopiedAt: string;
}

export interface ClipboardItemSummary {
  id: string;
  preview: string;
  contentLength: number;
  isPinned: boolean;
  createdAt: string;
  updatedAt: string;
  copyCount: number;
  lastCopiedAt: string;
}

export interface ClipboardChange {
  item: ClipboardItemSummary | null;
  removedIds: string[];
}

export type ClipboardFilter = "all" | "pinned";

export type ClipboardSort =
  | "copyCountDesc"
  | "copyCountAsc"
  | "lastCopiedDesc"
  | "lastCopiedAsc";
