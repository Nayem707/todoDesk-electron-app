import type {
  GscStatus,
  SeoToolkitProgressEvent,
  SeoToolkitResult,
  SeoToolkitRun,
  SeoToolkitStartInput,
  SeoToolkitSummary,
} from "../types/seoToolkit";
import { unwrap } from "../../../../utils/errors";

function api() {
  if (!window.seoToolkitAPI) {
    throw new Error("SEO Toolkit is unavailable. Restart the application.");
  }
  return window.seoToolkitAPI;
}

export const seoToolkitService = {
  start: (input: SeoToolkitStartInput, requestId: string) => unwrap(api().start(input, requestId)),
  cancel: (requestId: string) => unwrap(api().cancel(requestId)),
  getHistory: () => unwrap(api().getHistory()),
  getReport: (id: string) => unwrap(api().getReport(id)),
  deleteReport: (id: string) => unwrap(api().deleteReport(id)),
  exportReport: (id: string, format: "json" | "csv" | "pdf") => unwrap(api().exportReport(id, format)),
  gscStatus: () => unwrap(api().gscStatus()),
  gscSaveConfig: (input: { clientId: string; clientSecret: string }) => unwrap(api().gscSaveConfig(input)),
  gscConnect: () => unwrap(api().gscConnect()),
  gscDisconnect: () => unwrap(api().gscDisconnect()),
  gscSites: () => unwrap(api().gscSites()),
  gscSitemaps: (siteUrl: string) => unwrap(api().gscSitemaps(siteUrl)),
  gscSubmitSitemap: (siteUrl: string, feedpath: string) => unwrap(api().gscSubmitSitemap(siteUrl, feedpath)),
  gscDeleteSitemap: (siteUrl: string, feedpath: string) => unwrap(api().gscDeleteSitemap(siteUrl, feedpath)),
  gscInspect: (siteUrl: string, inspectionUrl: string) => unwrap(api().gscInspect(siteUrl, inspectionUrl)),
  gscAnalytics: (siteUrl: string, input?: object) => unwrap(api().gscAnalytics(siteUrl, input)),
  onProgress: (callback: (event: SeoToolkitProgressEvent) => void) => api().onProgress(callback),
};

export type { GscStatus, SeoToolkitResult, SeoToolkitRun, SeoToolkitSummary };
