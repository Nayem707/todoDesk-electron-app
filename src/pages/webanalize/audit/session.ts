import { patchAppSession } from "../../../session/sessionClient";
import type { WebAuditResult, WebAuditStep } from "./types/webAudit";

export const webAuditSession: {
  url: string;
  pane: string;
  auditId: string | null;
  inflight: { requestId: string; step: WebAuditStep | null; promise: Promise<WebAuditResult> } | null;
} = { url: "", pane: "audit", auditId: null, inflight: null };

export function restoreWebAuditSession(input?: { url?: string; pane?: string } | null) {
  if (typeof input?.url === "string") {
    webAuditSession.url = input.url;
  }
  if (input?.pane === "audit" || input?.pane === "auditHistory") {
    webAuditSession.pane = input.pane;
  }
}

export function getWebAuditPane() {
  return webAuditSession.pane;
}

export function setWebAuditPane(pane: string) {
  webAuditSession.pane = pane;
  patchAppSession({ webAudit: { pane, url: webAuditSession.url } });
}
