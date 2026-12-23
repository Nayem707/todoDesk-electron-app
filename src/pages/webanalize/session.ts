import type { WebAnalyzeToolId } from "../../types/session";

/** Remembered across navigation / app restarts so returning to Web Analyze reopens the last tool. */
export let lastWebAnalyzeTool: WebAnalyzeToolId = "webScanner";

export function setLastWebAnalyzeTool(tool: WebAnalyzeToolId) {
  lastWebAnalyzeTool = tool;
}

export function restoreWebAnalyzeTool(tool?: string | null) {
  if (tool === "webScanner" || tool === "webAudit" || tool === "traceroute" || tool === "seoToolkit") {
    lastWebAnalyzeTool = tool;
  }
}
