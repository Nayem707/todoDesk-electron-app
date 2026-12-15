import * as webScannerRepository from "../database/webScannerRepository.js";
import { WebAnalyzeError, toWebAnalyzeError } from "../webAnalyze/errors.js";
import { parseTargetUrl } from "../webAnalyze/urlSafety.js";
import { runWebScan } from "./scanRunner.js";

const UNSAVED_ERROR_CODES = new Set(["INVALID_URL", "UNSUPPORTED_URL", "CANCELLED", "BUSY"]);

/** @type {{ requestId: string, controller: AbortController } | null} */
let active = null;

export function listScans() {
  return webScannerRepository.listWebScans();
}

export function getScan(id) {
  const scan = webScannerRepository.getWebScanById(id);
  if (!scan) {
    throw new Error("Web scan not found.");
  }
  return scan;
}

export function deleteScan(id) {
  return webScannerRepository.deleteWebScan(id);
}

/**
 * @param {unknown} url
 * @param {{ requestId: string, emit: (payload: { requestId: string, step: string }) => void }} options
 */
export async function startScan(url, { requestId, emit }) {
  if (active) {
    const error = new WebAnalyzeError("BUSY", "A web scan is already running. Wait for it to finish.");
    return { scan: null, error: { code: error.code, message: error.message } };
  }

  const controller = new AbortController();
  active = { requestId, controller };
  try {
    const report = await runWebScan(url, {
      signal: controller.signal,
      onProgress: (step) => emit({ requestId, step }),
    });
    const scan = webScannerRepository.createWebScan({
      url: report.url,
      status: "completed",
      report,
    });
    return { scan, error: null };
  } catch (thrown) {
    const error = toWebAnalyzeError(thrown);
    let scan = null;
    if (!UNSAVED_ERROR_CODES.has(error.code)) {
      scan = webScannerRepository.createWebScan({
        url: safeUrl(url),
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

export function shutdown() {
  active?.controller.abort();
  active = null;
}

/**
 * @param {string} id
 * @param {'json'|'csv'|'txt'} format
 */
export function exportScan(id, format = "json") {
  const scan = getScan(id);
  const report = scan.report;
  if (!report) {
    throw new Error("This scan has no report to export.");
  }
  if (format === "csv") {
    const lines = ["severity,category,id,title,summary,evidence,recommendation"];
    for (const f of report.findings || []) {
      lines.push(
        [f.severity, f.category, f.id, f.title, f.summary, f.evidence, f.recommendation]
          .map(csvEscape)
          .join(",")
      );
    }
    return { fileName: `web-scan-${scan.id.slice(0, 8)}.csv`, content: lines.join("\n"), mime: "text/csv" };
  }
  if (format === "txt") {
    const lines = [
      "TodoDesk Web Scanner Report",
      `URL: ${report.url}`,
      `Final: ${report.finalUrl}`,
      `Score: ${report.overallScore ?? "n/a"}`,
      `When: ${report.scannedAt}`,
      report.disclaimer,
      "",
    ];
    for (const f of report.findings || []) {
      lines.push(`[${f.severity}] ${f.title}`);
      lines.push(`  ${f.summary}`);
      if (f.evidence) {
        lines.push(`  evidence: ${f.evidence}`);
      }
      if (f.recommendation) {
        lines.push(`  fix: ${f.recommendation}`);
      }
    }
    return { fileName: `web-scan-${scan.id.slice(0, 8)}.txt`, content: lines.join("\n"), mime: "text/plain" };
  }
  return {
    fileName: `web-scan-${scan.id.slice(0, 8)}.json`,
    content: JSON.stringify(report, null, 2),
    mime: "application/json",
  };
}

function csvEscape(value) {
  const text = value == null ? "" : String(value);
  if (/[",\n]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

function safeUrl(input) {
  try {
    return parseTargetUrl(input).toString();
  } catch {
    return typeof input === "string" ? input.slice(0, 2048) : "";
  }
}
