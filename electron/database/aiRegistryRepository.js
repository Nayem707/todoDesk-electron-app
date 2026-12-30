import crypto from "crypto";
import { getDb, schedulePersist } from "./connection.js";

const USAGE_LIMIT = 5000;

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

const queryOne = (sql, params) => queryAll(sql, params)[0] ?? null;

function write(sql, params) {
  getDb().run(sql, params);
  schedulePersist();
}

function transaction(work) {
  const db = getDb();
  db.run("BEGIN");
  try {
    work(db);
    db.run("COMMIT");
    schedulePersist();
  } catch (error) {
    db.run("ROLLBACK");
    throw error;
  }
}

const mapProvider = (row) => ({
  id: row.id,
  name: row.name,
  type: row.type,
  baseUrl: row.base_url,
  enabled: Boolean(row.enabled),
  config: JSON.parse(row.config),
  status: row.status,
  statusMessage: row.status_message,
  checkedAt: row.checked_at,
});

const mapModel = (row) => ({
  id: row.id,
  providerId: row.provider_id,
  modelId: row.model_id,
  displayName: row.display_name,
  capabilities: JSON.parse(row.capabilities),
  enabled: Boolean(row.enabled),
  contextWindow: row.context_window,
  metadata: JSON.parse(row.metadata),
  availability: row.availability,
});

const mapAssignment = (row) => ({
  purpose: row.purpose,
  primaryModelId: row.primary_model_id,
  fallbackModelId: row.fallback_model_id,
  enabled: Boolean(row.enabled),
});

export const listProviders = () => queryAll("SELECT * FROM ai_providers ORDER BY created_at, name").map(mapProvider);

export function getProvider(id) {
  const row = queryOne("SELECT * FROM ai_providers WHERE id = ?", [id]);
  return row ? mapProvider(row) : null;
}

export function insertProvider({ name, type, baseUrl, enabled, config }) {
  const id = crypto.randomUUID();
  const at = now();
  write(
    `INSERT INTO ai_providers (id, name, type, base_url, enabled, config, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [id, name, type, baseUrl, enabled ? 1 : 0, JSON.stringify(config), at, at]
  );
  return getProvider(id);
}

export function updateProvider(id, { name, type, baseUrl, enabled, config }) {
  write(
    `UPDATE ai_providers SET name = ?, type = ?, base_url = ?, enabled = ?, config = ?, updated_at = ? WHERE id = ?`,
    [name, type, baseUrl, enabled ? 1 : 0, JSON.stringify(config), now(), id]
  );
  return getProvider(id);
}

export function setProviderStatus(id, status, message = "") {
  write(`UPDATE ai_providers SET status = ?, status_message = ?, checked_at = ? WHERE id = ?`, [
    status,
    message,
    status === "unknown" ? null : now(),
    id,
  ]);
}

/** Deleting a primary model also drops that purpose's fallback. */
function clearOrphanFallbacks(db) {
  db.run(`UPDATE ai_purpose_assignments SET fallback_model_id = NULL WHERE primary_model_id IS NULL`);
}

export function deleteProvider(id) {
  transaction((db) => {
    db.run("DELETE FROM ai_providers WHERE id = ?", [id]);
    clearOrphanFallbacks(db);
  });
}

export const listModels = () => queryAll("SELECT * FROM ai_models ORDER BY created_at, display_name").map(mapModel);

export function getModel(id) {
  const row = queryOne("SELECT * FROM ai_models WHERE id = ?", [id]);
  return row ? mapModel(row) : null;
}

const modelParams = (m) => [
  m.modelId,
  m.displayName,
  JSON.stringify(m.capabilities),
  m.enabled ? 1 : 0,
  m.contextWindow,
  JSON.stringify(m.metadata),
];

export function insertModel(model) {
  const id = crypto.randomUUID();
  const at = now();
  write(
    `INSERT INTO ai_models (id, provider_id, model_id, display_name, capabilities, enabled, context_window, metadata,
       availability, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [id, model.providerId, ...modelParams(model), model.availability ?? "unknown", at, at]
  );
  return getModel(id);
}

export function updateModel(id, model) {
  write(
    `UPDATE ai_models SET model_id = ?, display_name = ?, capabilities = ?, enabled = ?, context_window = ?,
       metadata = ?, availability = ?, updated_at = ? WHERE id = ?`,
    [...modelParams(model), model.availability, now(), id]
  );
  return getModel(id);
}

export function setModelAvailability(id, availability) {
  write("UPDATE ai_models SET availability = ? WHERE id = ?", [availability, id]);
}

export function resetAvailability(providerId) {
  write("UPDATE ai_models SET availability = 'unknown' WHERE provider_id = ?", [providerId]);
}

export function deleteModel(id) {
  transaction((db) => {
    db.run("DELETE FROM ai_models WHERE id = ?", [id]);
    clearOrphanFallbacks(db);
  });
}

export const listAssignments = () => queryAll("SELECT * FROM ai_purpose_assignments").map(mapAssignment);

export function getAssignment(purpose) {
  const row = queryOne("SELECT * FROM ai_purpose_assignments WHERE purpose = ?", [purpose]);
  return row ? mapAssignment(row) : null;
}

export function saveAssignment({ purpose, primaryModelId, fallbackModelId, enabled }) {
  write(
    `INSERT INTO ai_purpose_assignments (purpose, primary_model_id, fallback_model_id, enabled, updated_at)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(purpose) DO UPDATE SET primary_model_id = excluded.primary_model_id,
       fallback_model_id = excluded.fallback_model_id, enabled = excluded.enabled, updated_at = excluded.updated_at`,
    [purpose, primaryModelId, fallbackModelId, enabled ? 1 : 0, now()]
  );
  return getAssignment(purpose);
}

export function getPreferences() {
  const row = queryOne("SELECT * FROM ai_preferences WHERE id = 1");
  return {
    autoFallback: Boolean(row.auto_fallback),
    timeoutSeconds: row.timeout_seconds,
    retryAttempts: row.retry_attempts,
    streaming: Boolean(row.streaming),
    persistConversations: Boolean(row.persist_conversations),
    errorHandling: row.error_handling,
  };
}

export function savePreferences(p) {
  write(
    `UPDATE ai_preferences SET auto_fallback = ?, timeout_seconds = ?, retry_attempts = ?, streaming = ?,
       persist_conversations = ?, error_handling = ?, updated_at = ? WHERE id = 1`,
    [
      p.autoFallback ? 1 : 0,
      p.timeoutSeconds,
      p.retryAttempts,
      p.streaming ? 1 : 0,
      p.persistConversations ? 1 : 0,
      p.errorHandling,
      now(),
    ]
  );
  return getPreferences();
}

export function recordUsage(entry) {
  transaction((db) => {
    db.run(
      `INSERT INTO ai_usage (id, purpose, provider_name, model_name, success, error_code, duration_ms,
         input_tokens, output_tokens, cost_usd, fallback_from, fallback_reason, conversation_id, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        crypto.randomUUID(),
        entry.purpose,
        entry.providerName,
        entry.modelName,
        entry.success ? 1 : 0,
        entry.errorCode ?? null,
        Math.round(entry.durationMs),
        entry.inputTokens ?? null,
        entry.outputTokens ?? null,
        entry.costUsd ?? null,
        entry.fallbackFrom ?? null,
        entry.fallbackReason ?? null,
        entry.conversationId ?? null,
        now(),
      ]
    );
    db.run(
      `DELETE FROM ai_usage WHERE id IN (SELECT id FROM ai_usage ORDER BY created_at DESC LIMIT -1 OFFSET ?)`,
      [USAGE_LIMIT]
    );
  });
}

export function getUsage() {
  const totals = queryOne(`
    SELECT COUNT(*) AS total, COALESCE(SUM(success), 0) AS succeeded, AVG(duration_ms) AS avg_ms,
      SUM(input_tokens) AS input_tokens, SUM(output_tokens) AS output_tokens,
      COUNT(input_tokens) AS token_requests, SUM(cost_usd) AS cost, COUNT(cost_usd) AS cost_requests
    FROM ai_usage`);
  const byModel = queryAll(`
    SELECT provider_name, model_name, COUNT(*) AS total, SUM(success) AS succeeded, AVG(duration_ms) AS avg_ms,
      SUM(input_tokens) AS input_tokens, SUM(output_tokens) AS output_tokens, SUM(cost_usd) AS cost
    FROM ai_usage GROUP BY provider_name, model_name ORDER BY total DESC`);
  const fallbacks = queryAll(
    `SELECT * FROM ai_usage WHERE fallback_from IS NOT NULL ORDER BY created_at DESC LIMIT 20`
  );
  const events = queryAll(
    `SELECT created_at, provider_name, model_name, success, duration_ms, input_tokens, output_tokens, cost_usd
     FROM ai_usage ORDER BY created_at ASC`
  );
  return {
    total: totals.total,
    succeeded: totals.succeeded,
    failed: totals.total - totals.succeeded,
    averageMs: totals.avg_ms === null ? null : Math.round(totals.avg_ms),
    inputTokens: totals.input_tokens,
    outputTokens: totals.output_tokens,
    tokenRequests: totals.token_requests,
    costUsd: totals.cost,
    costRequests: totals.cost_requests,
    byModel: byModel.map((row) => ({
      providerName: row.provider_name,
      modelName: row.model_name,
      total: row.total,
      succeeded: row.succeeded,
      averageMs: Math.round(row.avg_ms),
      inputTokens: row.input_tokens,
      outputTokens: row.output_tokens,
      costUsd: row.cost,
    })),
    fallbacks: fallbacks.map((row) => ({
      id: row.id,
      purpose: row.purpose,
      from: row.fallback_from,
      to: `${row.provider_name} / ${row.model_name}`,
      reason: row.fallback_reason,
      success: Boolean(row.success),
      createdAt: row.created_at,
    })),
    events: events.map((row) => ({
      createdAt: row.created_at,
      providerName: row.provider_name,
      modelName: row.model_name,
      success: Boolean(row.success),
      durationMs: row.duration_ms,
      inputTokens: row.input_tokens,
      outputTokens: row.output_tokens,
      costUsd: row.cost_usd,
    })),
  };
}

export const clearUsage = () => write("DELETE FROM ai_usage", []);

const CHAT_PURPOSES = ["assistant", "coding", "summarization", "translation", "vision"];

/** Links older chat usage that was recorded before requests stored a conversation id. */
export function claimConversationUsage(conversationId, start, end, blockedWindows) {
  const rows = queryAll(
    `SELECT id, created_at FROM ai_usage
     WHERE conversation_id IS NULL
       AND purpose IN (${CHAT_PURPOSES.map(() => "?").join(", ")})
       AND created_at >= ? AND created_at <= ?`,
    [...CHAT_PURPOSES, start, end]
  );
  for (const row of rows) {
    const taken = blockedWindows.some(([from, to]) => row.created_at >= from && row.created_at <= to);
    if (!taken) {
      write("UPDATE ai_usage SET conversation_id = ? WHERE id = ? AND conversation_id IS NULL", [conversationId, row.id]);
    }
  }
}

export function listRecentUsage(limit = 500) {
  return queryAll(
    `SELECT provider_name, model_name, success, duration_ms, created_at FROM ai_usage
     ORDER BY created_at DESC, rowid DESC LIMIT ?`,
    [limit]
  ).map((row) => ({
    providerName: row.provider_name,
    modelName: row.model_name,
    success: Boolean(row.success),
    durationMs: row.duration_ms,
    createdAt: row.created_at,
  }));
}

export function listConversationUsage(conversationId) {
  return queryAll(
    `SELECT * FROM ai_usage WHERE conversation_id = ? ORDER BY created_at ASC, id ASC`,
    [conversationId]
  ).map((row) => ({
    id: row.id,
    purpose: row.purpose,
    providerName: row.provider_name,
    modelName: row.model_name,
    success: Boolean(row.success),
    errorCode: row.error_code,
    durationMs: row.duration_ms,
    inputTokens: row.input_tokens,
    outputTokens: row.output_tokens,
    createdAt: row.created_at,
  }));
}

export const deleteConversationUsage = (conversationId) =>
  write("DELETE FROM ai_usage WHERE conversation_id = ?", [conversationId]);
