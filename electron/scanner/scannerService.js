import fs from "fs";
import path from "path";
import { dialog } from "electron";
import * as scanRepository from "../database/scanRepository.js";
import { listAdapterStatuses, scanFile } from "./engine.js";
import { ScannerError, toScannerError } from "./errors.js";
import { listFilesRecursive, normalizeUserPath } from "./pathPolicy.js";
import {
  assertNotQuarantinePath,
  deleteQuarantinedFile,
  quarantineFile,
  restoreQuarantinedFile,
} from "./quarantine.js";

const UNSAVED_ERROR_CODES = new Set(["CANCELLED", "BUSY", "INVALID_PATH", "TOO_MANY_FILES"]);

/** @type {{ requestId: string, controller: AbortController } | null} */
let active = null;

export function getEngineStatus() {
  return { adapters: listAdapterStatuses() };
}

export function listScans() {
  return scanRepository.listScans();
}

export function getScan(id) {
  const scan = scanRepository.getScanById(id);
  if (!scan) {
    throw new Error("Scan not found.");
  }
  return scan;
}

export function deleteScan(id) {
  return scanRepository.deleteScan(id);
}

export function listQuarantine() {
  return scanRepository.listQuarantine();
}

/**
 * @param {import('electron').BrowserWindow | null} win
 * @param {'files' | 'directory'} mode
 */
export async function pickTargets(win, mode) {
  if (!win) {
    throw new ScannerError("NO_WINDOW", "No application window is available.");
  }
  if (mode === "directory") {
    const result = await dialog.showOpenDialog(win, {
      title: "Select folder to scan",
      properties: ["openDirectory"],
    });
    if (result.canceled || !result.filePaths.length) {
      return { cancelled: true, paths: [] };
    }
    return { cancelled: false, paths: result.filePaths.map((p) => normalizeUserPath(p)) };
  }
  const result = await dialog.showOpenDialog(win, {
    title: "Select files to scan",
    properties: ["openFile", "multiSelections"],
  });
  if (result.canceled || !result.filePaths.length) {
    return { cancelled: true, paths: [] };
  }
  return { cancelled: false, paths: result.filePaths.map((p) => normalizeUserPath(p)) };
}

/**
 * @param {string[]} paths
 * @param {{ requestId: string, emit: (payload: object) => void }} options
 */
export async function startScan(paths, { requestId, emit }) {
  if (active) {
    const error = new ScannerError("BUSY", "A scan is already running. Wait for it to finish or cancel it.");
    return { scan: null, error: { code: error.code, message: error.message } };
  }
  if (!Array.isArray(paths) || !paths.length) {
    const error = new ScannerError("INVALID_PATH", "Choose at least one file or folder to scan.");
    return { scan: null, error: { code: error.code, message: error.message } };
  }

  const controller = new AbortController();
  active = { requestId, controller };
  const started = Date.now();

  try {
    const roots = paths.map((p) => {
      const resolved = normalizeUserPath(p);
      assertNotQuarantinePath(resolved);
      return resolved;
    });

    emit({ requestId, step: "enumerating", current: null, scanned: 0, total: 0 });

    /** @type {string[]} */
    const files = [];
    for (const root of roots) {
      const stat = await fs.promises.stat(root);
      if (stat.isFile()) {
        files.push(root);
      } else if (stat.isDirectory()) {
        const listed = await listFilesRecursive(root, {
          signal: controller.signal,
          onProgress: (count) => {
            emit({ requestId, step: "enumerating", current: root, scanned: 0, total: count });
          },
        });
        files.push(...listed);
      }
    }

    if (!files.length) {
      throw new ScannerError("INVALID_PATH", "No files were found to scan.");
    }

    emit({ requestId, step: "scanning", current: null, scanned: 0, total: files.length });

    /** @type {object[]} */
    const results = [];
    let cleanCount = 0;
    let suspiciousCount = 0;
    let threatCount = 0;

    for (let index = 0; index < files.length; index += 1) {
      if (controller.signal.aborted) {
        throw new ScannerError("CANCELLED", "The scan was cancelled.");
      }
      const filePath = files[index];
      emit({
        requestId,
        step: "scanning",
        current: filePath,
        scanned: index,
        total: files.length,
      });
      const fileResult = await scanFile(filePath, { signal: controller.signal });
      results.push(fileResult);
      if (fileResult.verdict === "clean") {
        cleanCount += 1;
      } else if (fileResult.verdict === "suspicious") {
        suspiciousCount += 1;
      } else {
        threatCount += 1;
      }
      // Keep the event loop free for progress IPC.
      if (index % 5 === 0) {
        await new Promise((resolve) => setImmediate(resolve));
      }
    }

    emit({ requestId, step: "saving", current: null, scanned: files.length, total: files.length });

    const durationMs = Date.now() - started;
    const label =
      roots.length === 1 ? path.basename(roots[0]) : `${roots.length} targets`;
    const report = {
      targets: roots,
      totalFiles: files.length,
      cleanCount,
      suspiciousCount,
      threatCount,
      durationMs,
      results,
      exportedAt: new Date().toISOString(),
    };
    const scan = scanRepository.createScan({
      targetLabel: label,
      targets: roots,
      status: "completed",
      report,
    });
    return { scan, error: null };
  } catch (thrown) {
    const error = toScannerError(thrown);
    let scan = null;
    if (!UNSAVED_ERROR_CODES.has(error.code)) {
      scan = scanRepository.createScan({
        targetLabel: paths.map((p) => path.basename(String(p))).join(", ").slice(0, 120) || "Scan",
        targets: paths.map(String),
        status: "failed",
        errorCode: error.code,
        errorMessage: error.message,
      });
    }
    return { scan, error: { code: error.code, message: error.message } };
  } finally {
    if (active?.requestId === requestId) {
      active = null;
    }
  }
}

export function cancelScan(requestId) {
  if (active && (!requestId || active.requestId === requestId)) {
    active.controller.abort();
    return { cancelled: true };
  }
  return { cancelled: false };
}

/**
 * @param {{ filePath: string, scanId?: string | null, detections?: object[], verdict?: string, severity?: string | null, sha256?: string | null }} input
 */
export async function quarantineThreat(input) {
  const filePath = normalizeUserPath(input.filePath);
  const moved = await quarantineFile(filePath, { sha256: input.sha256 ?? undefined });
  return scanRepository.createQuarantineItem({
    id: moved.id,
    scanId: input.scanId ?? null,
    originalPath: moved.originalPath,
    storedName: moved.storedName,
    sha256: moved.sha256 ?? input.sha256 ?? null,
    size: moved.size,
    verdict: input.verdict || "threat",
    severity: input.severity ?? null,
    detections: input.detections ?? [],
    quarantinedAt: moved.quarantinedAt,
  });
}

export async function restoreQuarantine(id) {
  const item = scanRepository.getQuarantineById(id);
  if (!item) {
    throw new Error("Quarantine item not found.");
  }
  await restoreQuarantinedFile(item.storedName, item.originalPath);
  scanRepository.deleteQuarantineItem(id);
  return { id, restoredPath: item.originalPath };
}

export async function deleteQuarantine(id) {
  const item = scanRepository.getQuarantineById(id);
  if (!item) {
    throw new Error("Quarantine item not found.");
  }
  await deleteQuarantinedFile(item.storedName);
  return scanRepository.deleteQuarantineItem(id);
}

export function shutdown() {
  active?.controller.abort();
  active = null;
}

/**
 * Build a plain-text export of a scan report (for copy/save in renderer).
 * @param {string} id
 */
export function exportScanReport(id) {
  const scan = getScan(id);
  const report = scan.report;
  if (!report) {
    throw new Error("This scan has no report to export.");
  }
  const lines = [
    "TodoDesk Malware Scanner Report",
    `Scan id: ${scan.id}`,
    `Target: ${scan.targetLabel}`,
    `Status: ${scan.status}`,
    `When: ${scan.createdAt}`,
    `Duration: ${report.durationMs ?? "?"} ms`,
    `Files: ${report.totalFiles}  clean=${report.cleanCount}  suspicious=${report.suspiciousCount}  threats=${report.threatCount}`,
    "",
  ];
  for (const file of report.results || []) {
    lines.push(`[${file.verdict}] ${file.path}`);
    lines.push(`  sha256=${file.sha256}  size=${file.size}`);
    for (const hit of file.detections || []) {
      lines.push(`  - ${hit.engine}: ${hit.name} (${hit.severity}) — ${hit.description}`);
    }
  }
  return { fileName: `scan-${scan.id.slice(0, 8)}.txt`, content: lines.join("\n") };
}
