import type {
  EngineStatus,
  ExportReport,
  PickTargetsResult,
  QuarantineItem,
  ScanJob,
  ScanStartResult,
  ScanSummary,
} from "../types/scanner";
import { unwrap } from "../../../utils/errors";

function api() {
  if (!window.scannerAPI) {
    throw new Error("Scanner API is unavailable. Restart the application.");
  }
  return window.scannerAPI;
}

export const scannerService = {
  getEngineStatus: (): Promise<EngineStatus> => unwrap(api().getEngineStatus()),
  pickTargets: (mode: "files" | "directory"): Promise<PickTargetsResult> =>
    unwrap(api().pickTargets(mode)),
  start: (paths: string[], requestId: string): Promise<ScanStartResult> =>
    unwrap(api().start(paths, requestId)),
  cancel: (requestId: string) => unwrap(api().cancel(requestId)),
  list: (): Promise<ScanSummary[]> => unwrap(api().list()),
  get: (id: string): Promise<ScanJob> => unwrap(api().get(id)),
  deleteScan: (id: string) => unwrap(api().deleteScan(id)),
  exportReport: (id: string): Promise<ExportReport> => unwrap(api().exportReport(id)),
  listQuarantine: (): Promise<QuarantineItem[]> => unwrap(api().listQuarantine()),
  quarantine: (input: {
    filePath: string;
    scanId?: string | null;
    detections?: unknown[];
    verdict?: string;
    severity?: string | null;
    sha256?: string | null;
  }): Promise<QuarantineItem> => unwrap(api().quarantine(input)),
  restoreQuarantine: (id: string) => unwrap(api().restoreQuarantine(id)),
  deleteQuarantine: (id: string) => unwrap(api().deleteQuarantine(id)),
  onProgress: (callback: Parameters<typeof window.scannerAPI.onProgress>[0]) =>
    api().onProgress(callback),
};
