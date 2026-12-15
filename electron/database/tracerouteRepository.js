import crypto from "crypto";
import { getDb, schedulePersist } from "./connection.js";

const MAX_HISTORY = 100;

function nowIso() {
  return new Date().toISOString();
}

function requireId(id) {
  if (typeof id !== "string" || !id.trim()) {
    throw new Error("Traceroute id is required.");
  }
  return id;
}

function parseJson(value, fallback) {
  if (!value) {
    return fallback;
  }
  try {
    return JSON.parse(value);
  } catch {
    return fallback;
  }
}

function mapSummary(row) {
  return {
    id: row.id,
    target: row.target,
    destination: row.destination ?? row.target,
    resolvedIp: row.resolved_ip ?? null,
    status: row.status,
    errorCode: row.error_code ?? null,
    errorMessage: row.error_message ?? null,
    outcome: row.outcome ?? null,
    reached: Boolean(row.reached),
    totalHops: Number(row.total_hops) || 0,
    durationMs: row.duration_ms == null ? null : Number(row.duration_ms),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapRow(row) {
  return {
    ...mapSummary(row),
    result: parseJson(row.result_json, null),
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
  return queryAll(sql, params)[0] ?? null;
}

function run(sql, params = []) {
  getDb().run(sql, params);
  schedulePersist();
}

export function listTraces() {
  return queryAll(
    `SELECT id, target, destination, resolved_ip, status, error_code, error_message, outcome,
            reached, total_hops, duration_ms, created_at, updated_at
     FROM traceroute_runs ORDER BY created_at DESC`
  ).map(mapSummary);
}

export function getTraceById(id) {
  const row = queryOne("SELECT * FROM traceroute_runs WHERE id = ?", [requireId(id)]);
  return row ? mapRow(row) : null;
}

/**
 * @param {{ target: string, status: 'completed'|'failed', result?: object | null,
 *   errorCode?: string | null, errorMessage?: string | null }} input
 */
export function createTrace(input) {
  const id = crypto.randomUUID();
  const timestamp = nowIso();
  const result = input.result ?? null;
  run(
    `INSERT INTO traceroute_runs
       (id, target, destination, resolved_ip, status, error_code, error_message, outcome,
        reached, total_hops, result_json, duration_ms, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      input.target,
      result?.destination ?? input.target,
      result?.resolvedIp ?? null,
      input.status,
      input.errorCode ?? null,
      input.errorMessage ?? null,
      result?.outcome ?? null,
      result?.reached ? 1 : 0,
      result?.totalHops ?? 0,
      result ? JSON.stringify(result) : null,
      result?.durationMs ?? null,
      timestamp,
      timestamp,
    ]
  );
  prune();
  return getTraceById(id);
}

export function deleteTrace(id) {
  run("DELETE FROM traceroute_runs WHERE id = ?", [requireId(id)]);
  return { id };
}

function prune() {
  const rows = queryAll("SELECT id FROM traceroute_runs ORDER BY created_at DESC");
  for (const row of rows.slice(MAX_HISTORY)) {
    run("DELETE FROM traceroute_runs WHERE id = ?", [row.id]);
  }
}
