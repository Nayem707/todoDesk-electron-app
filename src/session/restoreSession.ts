import { restoreAssistantSession } from "../pages/assistant/session";
import { restoreBgRemoveSession } from "../pages/bgremover/session";
import { restoreClipboardSession } from "../pages/clipboard/session";
import { restoreMarkdownSession } from "../pages/markdown/session";
import { restoreQuizSession } from "../pages/quiz/session";
import { restoreMalwareScannerSession } from "../pages/scanner/session";
import { applyTodoSession } from "../pages/todo/store/applySession";
import { restoreWebAnalyzeTool } from "../pages/webanalize/session";
import { restoreWebAuditSession } from "../pages/webanalize/audit/session";
import { restoreWebScannerSession } from "../pages/webanalize/scanner/session";
import { restoreSeoToolkitSession } from "../pages/webanalize/seotoolkit/session";
import { restoreTracerouteSession } from "../pages/webanalize/traceroute/session";
import type { AppSession } from "../types/session";

/** Apply persisted module UI state before the matching view mounts. */
export function restoreFeatureSessions(session: AppSession) {
  applyTodoSession(session);
  restoreClipboardSession(session.clipboard);
  restoreMarkdownSession(session.markdown);
  restoreAssistantSession(session.assistant);
  restoreWebAnalyzeTool(session.webAnalyze?.tool);
  restoreWebScannerSession(session.webScanner);
  restoreWebAuditSession(session.webAudit);
  restoreTracerouteSession(session.traceroute);
  restoreMalwareScannerSession(session.scanner);
  restoreQuizSession(session.quiz);
  restoreBgRemoveSession(session.bgRemove);
  restoreSeoToolkitSession(session.seoToolkit);
}
