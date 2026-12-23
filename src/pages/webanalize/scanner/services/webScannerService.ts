import type { WebScan, WebScanExport, WebScanResult, WebScanSummary } from "../types/webScanner";
import { unwrap } from "../../../../utils/errors";

function api() {
  if (!window.webScannerAPI) {
    throw new Error("Web Scanner API is unavailable. Restart the application.");
  }
  return window.webScannerAPI;
}

export const webScannerService = {
  start: (url: string, requestId: string): Promise<WebScanResult> =>
    unwrap(api().start(url, requestId)),
  cancel: (requestId: string) => unwrap(api().cancel(requestId)),
  getHistory: (): Promise<WebScanSummary[]> => unwrap(api().getHistory()),
  getScan: (id: string): Promise<WebScan> => unwrap(api().getScan(id)),
  deleteScan: (id: string) => unwrap(api().deleteScan(id)),
  exportReport: (id: string, format: "json" | "csv" | "txt"): Promise<WebScanExport> =>
    unwrap(api().exportReport(id, format)),
  onProgress: (callback: Parameters<typeof window.webScannerAPI.onProgress>[0]) =>
    api().onProgress(callback),
};
