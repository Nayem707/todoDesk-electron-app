import * as seoToolkitRepository from "../database/seoToolkitRepository.js";
import { WebAnalyzeError, toWebAnalyzeError } from "../webAnalyze/errors.js";
import { parseTargetUrl } from "../webAnalyze/urlSafety.js";
import { runSeoCrawl } from "./crawlEngine.js";
import {
  connectGsc,
  deleteGscSitemap,
  disconnectGsc,
  gscSearchAnalytics,
  gscStatus,
  inspectGscUrl,
  listGscSitemaps,
  listGscSites,
  submitGscSitemap,
} from "./gscClient.js";
import { saveGscConfig } from "./gscStore.js";
import { exportSeoReport } from "./reportExport.js";
import { runSitemapScan } from "./sitemapEngine.js";

const UNSAVED = new Set(["INVALID_URL", "UNSUPPORTED_URL", "CANCELLED", "BUSY"]);

/** @type {{ requestId: string, controller: AbortController } | null} */
let active = null;

export function listReports() {
  return seoToolkitRepository.getSeoReports();
}

export function getReport(id) {
  const row = seoToolkitRepository.getSeoReportById(id);
  if (!row) throw new Error("SEO report not found.");
  return row;
}

export function deleteReport(id) {
  return seoToolkitRepository.deleteSeoReport(id);
}

export function exportReport(id, format) {
  const row = getReport(id);
  if (!row.report) throw new Error("This run has no report to export.");
  const kind = format === "csv" || format === "pdf" ? format : "json";
  return exportSeoReport(row.report, kind);
}

/**
 * @param {{ mode?: string, url?: string, options?: object }} input
 * @param {{ requestId: string, emit: (payload: object) => void }} ctx
 */
export async function startRun(input, { requestId, emit }) {
  if (active) {
    const error = new WebAnalyzeError("BUSY", "An SEO scan is already running.");
    return { report: null, error: { code: error.code, message: error.message } };
  }
  const mode = input?.mode === "crawl" ? "crawl" : "sitemap";
  const controller = new AbortController();
  active = { requestId, controller };
  try {
    const url = typeof input?.url === "string" ? input.url : "";
    parseTargetUrl(url);
    emit({ requestId, step: "start", detail: mode });
    const report =
      mode === "crawl"
        ? await runSeoCrawl(url, {
            ...(input.options || {}),
            signal: controller.signal,
            emit,
            requestId,
          })
        : await runSitemapScan(url, {
            ...(input.options || {}),
            signal: controller.signal,
            emit,
            requestId,
            checkStatus: input.options?.checkStatus !== false,
          });
    const saved = seoToolkitRepository.createSeoReport({
      url: report.url,
      status: "completed",
      report,
      kind: report.kind,
    });
    return { report: saved, error: null };
  } catch (thrown) {
    const error = toWebAnalyzeError(thrown);
    let saved = null;
    if (!UNSAVED.has(error.code)) {
      saved = seoToolkitRepository.createSeoReport({
        url: safeUrl(input?.url),
        status: "failed",
        errorCode: error.code,
        errorMessage: error.message,
        kind: mode,
      });
    }
    return { report: saved, error: { code: error.code, message: error.message } };
  } finally {
    if (active?.requestId === requestId) active = null;
  }
}

export function cancelRun(requestId) {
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

export function getGscStatus() {
  return gscStatus();
}

export function saveGoogleConfig(input) {
  return saveGscConfig(input || {});
}

export function connectGoogle() {
  return connectGsc();
}

export function disconnectGoogle() {
  return disconnectGsc();
}

export function listSites() {
  return listGscSites();
}

export function listSitemaps(siteUrl) {
  return listGscSitemaps(siteUrl);
}

export function submitSitemap(siteUrl, feedpath) {
  return submitGscSitemap(siteUrl, feedpath);
}

export function deleteSitemap(siteUrl, feedpath) {
  return deleteGscSitemap(siteUrl, feedpath);
}

export function inspectUrl(siteUrl, inspectionUrl) {
  return inspectGscUrl(siteUrl, inspectionUrl);
}

export function searchAnalytics(siteUrl, input) {
  return gscSearchAnalytics(siteUrl, input || {});
}

function safeUrl(url) {
  try {
    return parseTargetUrl(String(url || "")).toString();
  } catch {
    return typeof url === "string" ? url.slice(0, 2048) : "";
  }
}
