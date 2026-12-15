import crypto from "crypto";
import { getDb, schedulePersist } from "./connection.js";

const MAX_HISTORY = 100;

function nowIso() {
  return new Date().toISOString();
}

function requireId(id) {
  if (typeof id !== "string" || !id.trim()) {
    throw new Error("Web scan id is required.");
  }
  return id;
}

function parseReport(value) {
  if (!value) {
    return null;
  }
  try {
    const parsed = JSON.parse(value);
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
}

function mapSummary(row) {
  return {
    id: row.id,
    url: row.url,
    finalUrl: row.final_url ?? null,
    domain: row.domain ?? "",
    status: row.status,
    errorCode: row.error_code ?? null,
    errorMessage: row.error_message ?? null,
    overallScore: row.overall_score == null ? null : Number(row.overall_score),
    criticalCount: Number(row.critical_count) || 0,
    highCount: Number(row.high_count) || 0,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapRow(row) {
  return {
    ...mapSummary(row),
    report: parseReport(row.report_json),
    durationMs: row.duration_ms == null ? null : Number(row.duration_ms),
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

export function listWebScans() {
  return queryAll(
    `SELECT id, url, final_url, domain, status, error_code, error_message, overall_score,
            critical_count, high_count, created_at, updated_at
     FROM web_scans ORDER BY created_at DESC`
  ).map(mapSummary);
}

export function getWebScanById(id) {
  const row = queryOne("SELECT * FROM web_scans WHERE id = ?", [requireId(id)]);
  return row ? mapRow(row) : null;
}

/**
 * @param {{ url: string, status: 'completed'|'failed', report?: object | null,
 *   errorCode?: string | null, errorMessage?: string | null }} input
 */
export function createWebScan(input) {
  const id = crypto.randomUUID();
  const timestamp = nowIso();
  const report = input.report ?? null;
  run(
    `INSERT INTO web_scans
       (id, url, final_url, domain, status, error_code, error_message, overall_score,
        critical_count, high_count, report_json, duration_ms, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      input.url,
      report?.finalUrl ?? null,
      report?.domain ?? "",
      input.status,
      input.errorCode ?? null,
      input.errorMessage ?? null,
      report?.overallScore ?? null,
      report?.severityCounts?.critical ?? 0,
      report?.severityCounts?.high ?? 0,
      report ? JSON.stringify(report) : null,
      report?.durationMs ?? null,
      timestamp,
      timestamp,
    ]
  );
  prune();
  return getWebScanById(id);
}

export function deleteWebScan(id) {
  run("DELETE FROM web_scans WHERE id = ?", [requireId(id)]);
  return { id };
}

function prune() {
  const rows = queryAll("SELECT id FROM web_scans ORDER BY created_at DESC");
  for (const row of rows.slice(MAX_HISTORY)) {
    run("DELETE FROM web_scans WHERE id = ?", [row.id]);
  }
}
