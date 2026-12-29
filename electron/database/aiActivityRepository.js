import crypto from "crypto";
import { getDb, schedulePersist } from "./connection.js";
import { IpcError } from "../ipc/ipcError.js";

const TYPES = new Set([
  "chat_created",
  "message_sent",
  "image_sent",
  "reply_received",
  "request_failed",
  "retry",
  "model_changed",
  "mode_changed",
]);
const CLIENT_TYPES = new Set(["model_changed", "mode_changed"]);
const LIMIT = 200;

const now = () => new Date().toISOString();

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

function write(sql, params) {
  getDb().run(sql, params);
  schedulePersist();
}

function clean(value) {
  if (typeof value !== "string") {
    return null;
  }
  const text = value.trim();
  return text ? text.slice(0, 180) : null;
}

function map(row) {
  return {
    id: row.id,
    conversationId: row.conversation_id,
    activityType: row.activity_type,
    oldValue: row.old_value,
    newValue: row.new_value,
    description: row.description,
    createdAt: row.created_at,
  };
}

export function recordActivity(conversationId, entry, createdAt = now()) {
  if (typeof conversationId !== "string" || !conversationId.trim() || !TYPES.has(entry?.activityType)) {
    return;
  }
  write(
    `INSERT INTO ai_activities (id, conversation_id, activity_type, old_value, new_value, description, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      crypto.randomUUID(),
      conversationId,
      entry.activityType,
      clean(entry.oldValue),
      clean(entry.newValue),
      clean(entry.description) ?? "",
      createdAt,
    ]
  );
  write(
    `DELETE FROM ai_activities WHERE conversation_id = ? AND id NOT IN (
       SELECT id FROM ai_activities WHERE conversation_id = ? ORDER BY created_at DESC, id DESC LIMIT ?
     )`,
    [conversationId, conversationId, LIMIT]
  );
}

export function recordClientActivity(conversationId, entry) {
  if (!CLIENT_TYPES.has(entry?.activityType)) {
    throw new IpcError("VALIDATION_ERROR", "That activity cannot be recorded.", "validation");
  }
  if (typeof conversationId !== "string" || !conversationId.trim()) {
    throw new IpcError("VALIDATION_ERROR", "Conversation id is invalid.", "validation");
  }
  const oldValue = clean(entry.oldValue);
  const newValue = clean(entry.newValue);
  if (!newValue || oldValue === newValue) {
    return null;
  }
  recordActivity(conversationId, {
    activityType: entry.activityType,
    oldValue,
    newValue,
    description: entry.activityType === "model_changed" ? "Model switched" : "Mode switched",
  });
  return listActivities(conversationId)[0] ?? null;
}

export function listActivities(conversationId) {
  return queryAll(
    `SELECT * FROM ai_activities WHERE conversation_id = ? ORDER BY created_at DESC, id DESC`,
    [conversationId]
  ).map(map);
}

export function deleteConversationActivities(conversationId) {
  write("DELETE FROM ai_activities WHERE conversation_id = ?", [conversationId]);
}
