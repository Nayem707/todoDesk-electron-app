import { patchAppSession } from "../../../session/sessionClient";
import type { SeoToolkitPane, SeoToolkitResult } from "./types/seoToolkit";

export const seoToolkitSession: {
  url: string;
  pane: SeoToolkitPane;
  reportId: string | null;
  inflight: { requestId: string; step: string | null; promise: Promise<SeoToolkitResult> } | null;
} = { url: "", pane: "sitemap", reportId: null, inflight: null };

export function restoreSeoToolkitSession(input?: { url?: string; pane?: string } | null) {
  if (typeof input?.url === "string") {
    seoToolkitSession.url = input.url;
  }
  if (input?.pane === "sitemap" || input?.pane === "crawl" || input?.pane === "history" || input?.pane === "gsc") {
    seoToolkitSession.pane = input.pane;
  }
}

export function getSeoToolkitPane() {
  return seoToolkitSession.pane;
}

export function setSeoToolkitPane(pane: SeoToolkitPane) {
  seoToolkitSession.pane = pane;
  patchAppSession({ seoToolkit: { pane, url: seoToolkitSession.url } });
}
