import crypto from "crypto";
import { getDb, schedulePersist } from "./connection.js";
import {
  CLIPBOARD_HISTORY_LIMIT,
  CLIPBOARD_PREVIEW_SOURCE_LENGTH,
  previewClipboardContent,
  selectClipboardIdsToPrune,
} from "./clipboardHistory.js";

const MAX_CONTENT_LENGTH = 100_000;

export { CLIPBOARD_HISTORY_LIMIT };

const LIST_SQL = `
  SELECT
    items.id AS id,
    items.content AS content,
    items.is_pinned AS is_pinned,
    items.created_at AS created_at,
    items.updated_at AS updated_at,
    usage.copy_count AS copy_count,
    usage.last_copied_at AS last_copied_at
  FROM clipboard_items items
  INNER JOIN clipboard_usage usage ON usage.clipboard_item_id = items.id
`;

const SUMMARY_SQL = `
  SELECT
    items.id AS id,
    substr(items.content, 1, ${CLIPBOARD_PREVIEW_SOURCE_LENGTH}) AS content,
    length(items.content) AS content_length,
    items.is_pinned AS is_pinned,
    items.created_at AS created_at,
    items.updated_at AS updated_at,
    usage.copy_count AS copy_count,
    usage.last_copied_at AS last_copied_at
  FROM clipboard_items items
  INNER JOIN clipboard_usage usage ON usage.clipboard_item_id = items.id
`;

const ORDER_SQL = `
  SELECT
    items.id AS id,
    items.is_pinned AS is_pinned
  FROM clipboard_items items
  INNER JOIN clipboard_usage usage ON usage.clipboard_item_id = items.id
  ORDER BY usage.last_copied_at DESC, usage.copy_count DESC
`;

function nowIso() {
  return new Date().toISOString();
}

function requireId(id) {
  if (typeof id !== "string" || !id.trim()) {
    throw new Error("Clipboard item id is required.");
  }
  return id;
}

export function normalizeClipboardContent(content) {
  if (typeof content !== "string") {
    return null;
  }
  const next = content.length > MAX_CONTENT_LENGTH ? content.slice(0, MAX_CONTENT_LENGTH) : content;
  if (!next.trim()) {
    return null;
  }
  return next;
}

function mapRow(row) {
  return {
    id: row.id,
    content: row.content,
    isPinned: Boolean(row.is_pinned),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    copyCount: Number(row.copy_count ?? 0),
    lastCopiedAt: row.last_copied_at,
  };
}

function mapSummary(item) {
  return {
    id: item.id,
    preview: previewClipboardContent(item.content),
    contentLength: item.content.length,
    isPinned: item.isPinned,
    createdAt: item.createdAt,
    updatedAt: item.updatedAt,
    copyCount: item.copyCount,
    lastCopiedAt: item.lastCopiedAt,
  };
}

function mapSummaryRow(row) {
  return {
    id: row.id,
    preview: previewClipboardContent(row.content),
    contentLength: Number(row.content_length ?? 0),
    isPinned: Boolean(row.is_pinned),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    copyCount: Number(row.copy_count ?? 0),
    lastCopiedAt: row.last_copied_at,
  };
}

function queryAll(sql, params = []) {
  const stmt = getDb().prepare(sql);
  stmt.bind(params);
  const rows = [];
  while (stmt.step()) {
    rows.push(stmt.getAsObject());
  }
  stmt.free();
  return rows;
}

function queryOne(sql, params = []) {
  const rows = queryAll(sql, params);
  return rows[0] ?? null;
}

function withTransaction(work) {
  const db = getDb();
  db.run("BEGIN");
  try {
    work(db);
    db.run("COMMIT");
  } catch (error) {
    db.run("ROLLBACK");
    throw error;
  }
  schedulePersist();
}

function listClipboardRows() {
  return queryAll(
    `${LIST_SQL}
     ORDER BY usage.last_copied_at DESC, usage.copy_count DESC`
  ).map(mapRow);
}

function listClipboardSummaryRows() {
  return queryAll(
    `${SUMMARY_SQL}
     ORDER BY usage.last_copied_at DESC, usage.copy_count DESC`
  ).map(mapSummaryRow);
}

export function pruneClipboardHistory(limit = CLIPBOARD_HISTORY_LIMIT) {
  const items = queryAll(ORDER_SQL).map((row) => ({
    id: row.id,
    isPinned: Boolean(row.is_pinned),
  }));
  const removedIds = selectClipboardIdsToPrune(items, limit);
  if (removedIds.length === 0) {
    return [];
  }

  withTransaction((db) => {
    for (const id of removedIds) {
      db.run("DELETE FROM clipboard_items WHERE id = ?", [id]);
    }
  });
  return removedIds;
}

export function getAllClipboardItems() {
  pruneClipboardHistory();
  return listClipboardRows();
}

export function getClipboardSummaries() {
  pruneClipboardHistory();
  return listClipboardSummaryRows();
}

export function searchClipboardSummaries(query) {
  const needle = String(query || "").trim().toLowerCase();
  const items = getAllClipboardItems();
  if (!needle) {
    return items.map(mapSummary);
  }
  return items
    .filter((item) => item.content.toLowerCase().includes(needle))
    .map(mapSummary);
}

export function getClipboardSummaryById(id) {
  const item = getClipboardItemById(id);
  return item ? mapSummary(item) : null;
}

export function getClipboardItemById(id) {
  const row = queryOne(`${LIST_SQL} WHERE items.id = ?`, [requireId(id)]);
  return row ? mapRow(row) : null;
}

export function getClipboardItemByContent(content) {
  const row = queryOne(`${LIST_SQL} WHERE items.content = ?`, [content]);
  return row ? mapRow(row) : null;
}

function insertClipboardItem(content) {
  const timestamp = nowIso();
  const itemId = crypto.randomUUID();
  const usageId = crypto.randomUUID();

  withTransaction((db) => {
    db.run(
      `INSERT INTO clipboard_items (id, content, is_pinned, created_at, updated_at)
       VALUES (?, ?, 0, ?, ?)`,
      [itemId, content, timestamp, timestamp]
    );
    db.run(
      `INSERT INTO clipboard_usage (id, clipboard_item_id, copy_count, last_copied_at)
       VALUES (?, ?, 1, ?)`,
      [usageId, itemId, timestamp]
    );
  });

  return getClipboardItemById(itemId);
}

export function incrementClipboardUsage(id) {
  const existing = getClipboardItemById(requireId(id));
  if (!existing) {
    throw new Error("Clipboard item not found.");
  }

  const timestamp = nowIso();
  withTransaction((db) => {
    db.run(
      `UPDATE clipboard_usage
       SET copy_count = copy_count + 1, last_copied_at = ?
       WHERE clipboard_item_id = ?`,
      [timestamp, id]
    );
    db.run(`UPDATE clipboard_items SET updated_at = ? WHERE id = ?`, [timestamp, id]);
  });

  return getClipboardItemById(id);
}

export function recordExternalClipboardCopy(content) {
  const normalized = normalizeClipboardContent(content);
  if (!normalized) {
    return null;
  }

  const existing = getClipboardItemByContent(normalized);
  const item = existing
    ? incrementClipboardUsage(existing.id)
    : (() => {
        try {
          return insertClipboardItem(normalized);
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error);
          if (!message.toLowerCase().includes("unique")) {
            throw error;
          }
          const raced = getClipboardItemByContent(normalized);
          if (!raced) {
            throw error;
          }
          return incrementClipboardUsage(raced.id);
        }
      })();

  const removedIds = pruneClipboardHistory();
  const current = item ? getClipboardItemById(item.id) : null;
  return {
    item: current ? mapSummary(current) : null,
    removedIds,
  };
}

export function copyClipboardItemAgain(id) {
  incrementClipboardUsage(id);
  const removedIds = pruneClipboardHistory();
  const current = getClipboardItemById(id);
  if (!current) {
    throw new Error("Clipboard item not found.");
  }
  return { item: mapSummary(current), removedIds };
}

export function toggleClipboardPin(id) {
  const existing = getClipboardItemById(requireId(id));
  if (!existing) {
    throw new Error("Clipboard item not found.");
  }

  const timestamp = nowIso();
  withTransaction((db) => {
    db.run(`UPDATE clipboard_items SET is_pinned = ?, updated_at = ? WHERE id = ?`, [
      existing.isPinned ? 0 : 1,
      timestamp,
      id,
    ]);
  });

  const updated = getClipboardItemById(id);
  const removedIds = updated?.isPinned ? [] : pruneClipboardHistory();
  const current = updated ? getClipboardItemById(id) : null;
  return { item: current ? mapSummary(current) : null, removedIds };
}

export function deleteClipboardItem(id) {
  const existing = getClipboardItemById(requireId(id));
  if (!existing) {
    throw new Error("Clipboard item not found.");
  }

  withTransaction((db) => {
    db.run("DELETE FROM clipboard_items WHERE id = ?", [id]);
  });

  return { id };
}
