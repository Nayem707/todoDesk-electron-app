export const CLIPBOARD_HISTORY_LIMIT = 100;
export const CLIPBOARD_PREVIEW_LENGTH = 280;
export const CLIPBOARD_PREVIEW_SOURCE_LENGTH = 800;

export function previewClipboardContent(content, max = CLIPBOARD_PREVIEW_LENGTH) {
  const compact = String(content || "").replace(/\s+/g, " ").trim();
  if (compact.length <= max) {
    return compact;
  }
  return `${compact.slice(0, max)}…`;
}

/**
 * Items must already be sorted newest-first.
 * Pinned items are never removed. When pinned items already fill the cap,
 * keep the newest unpinned item so a live copy still appears.
 */
export function selectClipboardIdsToPrune(items, limit = CLIPBOARD_HISTORY_LIMIT) {
  const pinnedCount = items.filter((item) => item.isPinned).length;
  const unpinnedKeep = Math.max(pinnedCount >= limit ? 1 : 0, Math.max(0, limit - pinnedCount));
  return items
    .filter((item) => !item.isPinned)
    .slice(unpinnedKeep)
    .map((item) => item.id);
}
