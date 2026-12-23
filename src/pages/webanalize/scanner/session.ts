import { patchAppSession } from "../../../session/sessionClient";
import type { WebScanResult, WebScanStep } from "./types/webScanner";

export const webScannerSession: {
  url: string;
  pane: string;
  scanId: string | null;
  inflight: { requestId: string; step: WebScanStep | null; promise: Promise<WebScanResult> } | null;
} = { url: "", pane: "scan", scanId: null, inflight: null };

export function restoreWebScannerSession(input?: { url?: string; pane?: string } | null) {
  if (typeof input?.url === "string") {
    webScannerSession.url = input.url;
  }
  if (input?.pane === "scan" || input?.pane === "history") {
    webScannerSession.pane = input.pane;
  }
}

export function getWebScannerPane() {
  return webScannerSession.pane;
}

export function setWebScannerPane(pane: string) {
  webScannerSession.pane = pane;
  patchAppSession({ webScanner: { pane, url: webScannerSession.url } });
}
