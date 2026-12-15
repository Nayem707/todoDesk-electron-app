import crypto from "crypto";
import { getDb, schedulePersist } from "./connection.js";

const MAX_HISTORY = 100;

function nowIso() {
  return new Date().toISOString();
}

function requireId(id) {
  if (typeof id !== "string" || !id.trim()) {
    throw new Error("Scan id is required.");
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

function mapScanSummary(row) {
  return {
    id: row.id,
    targetLabel: row.target_label,
    status: row.status,
    errorCode: row.error_code ?? null,
    errorMessage: row.error_message ?? null,
    totalFiles: Number(row.total_files) || 0,
    cleanCount: Number(row.clean_count) || 0,
    suspiciousCount: Number(row.suspicious_count) || 0,
    threatCount: Number(row.threat_count) || 0,
    durationMs: row.duration_ms == null ? null : Number(row.duration_ms),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapScan(row) {
  return {
    ...mapScanSummary(row),
    targets: parseJson(row.targets_json, []),
    report: parseJson(row.report_json, null),
  };
}

function mapQuarantine(row) {
  return {
    id: row.id,
    scanId: row.scan_id ?? null,
    originalPath: row.original_path,
    storedName: row.stored_name,
    sha256: row.sha256 ?? null,
    size: row.size == null ? null : Number(row.size),
    verdict: row.verdict,
    severity: row.severity ?? null,
    detections: parseJson(row.detections_json, []),
    quarantinedAt: row.quarantined_at,
  };
}

export function listScans() {
  return queryAll(
    `SELECT id, target_label, status, error_code, error_message, total_files, clean_count,
            suspicious_count, threat_count, duration_ms, created_at, updated_at
     FROM scan_jobs ORDER BY created_at DESC`
  ).map(mapScanSummary);
}

export function getScanById(id) {
  const row = queryOne("SELECT * FROM scan_jobs WHERE id = ?", [requireId(id)]);
  return row ? mapScan(row) : null;
}

/**
 * @param {{ targetLabel: string, targets: string[], status: string, report?: object | null,
 *   errorCode?: string | null, errorMessage?: string | null }} input
 */
export function createScan(input) {
  const id = crypto.randomUUID();
  const timestamp = nowIso();
  const report = input.report ?? null;
  run(
    `INSERT INTO scan_jobs
       (id, target_label, targets_json, status, error_code, error_message, total_files, clean_count,
        suspicious_count, threat_count, report_json, duration_ms, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      input.targetLabel,
      JSON.stringify(input.targets ?? []),
      input.status,
      input.errorCode ?? null,
      input.errorMessage ?? null,
      report?.totalFiles ?? 0,
      report?.cleanCount ?? 0,
      report?.suspiciousCount ?? 0,
      report?.threatCount ?? 0,
      report ? JSON.stringify(report) : null,
      report?.durationMs ?? null,
      timestamp,
      timestamp,
    ]
  );
  pruneScans();
  return getScanById(id);
}

export function deleteScan(id) {
  run("DELETE FROM scan_jobs WHERE id = ?", [requireId(id)]);
  return { id };
}

function pruneScans() {
  const rows = queryAll("SELECT id FROM scan_jobs ORDER BY created_at DESC");
  if (rows.length <= MAX_HISTORY) {
    return;
  }
  for (const row of rows.slice(MAX_HISTORY)) {
    run("DELETE FROM scan_jobs WHERE id = ?", [row.id]);
  }
}

export function listQuarantine() {
  return queryAll(
    `SELECT * FROM quarantine_items ORDER BY quarantined_at DESC`
  ).map(mapQuarantine);
}

export function getQuarantineById(id) {
  const row = queryOne("SELECT * FROM quarantine_items WHERE id = ?", [requireId(id)]);
  return row ? mapQuarantine(row) : null;
}

/**
 * @param {object} item
 */
export function createQuarantineItem(item) {
  run(
    `INSERT INTO quarantine_items
       (id, scan_id, original_path, stored_name, sha256, size, verdict, severity, detections_json, quarantined_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      item.id,
      item.scanId ?? null,
      item.originalPath,
      item.storedName,
      item.sha256 ?? null,
      item.size ?? null,
      item.verdict,
      item.severity ?? null,
      JSON.stringify(item.detections ?? []),
      item.quarantinedAt,
    ]
  );
  return getQuarantineById(item.id);
}

export function deleteQuarantineItem(id) {
  run("DELETE FROM quarantine_items WHERE id = ?", [requireId(id)]);
  return { id };
}
