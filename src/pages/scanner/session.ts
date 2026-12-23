import { patchAppSession } from "../../session/sessionClient";
import type { ScanProgressEvent, ScanStartResult, ScanStep } from "./types/scanner";

export const malwareScannerSession: {
  paths: string[];
  pane: string;
  scanId: string | null;
  inflight: {
    requestId: string;
    step: ScanStep | null;
    progress: ScanProgressEvent | null;
    promise: Promise<ScanStartResult>;
  } | null;
} = { paths: [], pane: "scan", scanId: null, inflight: null };

export function restoreMalwareScannerSession(input?: { pane?: string } | null) {
  if (input?.pane === "scan" || input?.pane === "history" || input?.pane === "quarantine") {
    malwareScannerSession.pane = input.pane;
  }
}

export function getMalwareScannerPane() {
  return malwareScannerSession.pane;
}

export function setMalwareScannerPane(pane: string) {
  malwareScannerSession.pane = pane;
  patchAppSession({ scanner: { pane } });
}
