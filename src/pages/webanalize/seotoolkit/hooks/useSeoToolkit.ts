import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { patchAppSession } from "../../../../session/sessionClient";
import { seoToolkitService } from "../services/seoToolkitService";
import type {
  SeoToolkitMode,
  SeoToolkitPane,
  SeoToolkitProgressEvent,
  SeoToolkitResult,
  SeoToolkitRun,
  SeoToolkitSummary,
} from "../types/seoToolkit";
import { getErrorMessage } from "../../../../utils/errors";

const session: {
  url: string;
  pane: SeoToolkitPane;
  reportId: string | null;
  inflight: { requestId: string; step: string | null; promise: Promise<SeoToolkitResult> } | null;
} = { url: "", pane: "sitemap", reportId: null, inflight: null };

export function restoreSeoToolkitSession(input?: { url?: string; pane?: string } | null) {
  if (typeof input?.url === "string") session.url = input.url;
  if (input?.pane === "sitemap" || input?.pane === "crawl" || input?.pane === "history" || input?.pane === "gsc") {
    session.pane = input.pane;
  }
}

export function getSeoToolkitPane() {
  return session.pane;
}

export function setSeoToolkitPane(pane: SeoToolkitPane) {
  session.pane = pane;
  patchAppSession({ seoToolkit: { pane, url: session.url } });
}

export function useSeoToolkit() {
  const [url, setUrlState] = useState(session.url);
  const [running, setRunning] = useState(Boolean(session.inflight));
  const [progress, setProgress] = useState<SeoToolkitProgressEvent | null>(null);
  const [run, setRun] = useState<SeoToolkitRun | null>(null);
  const [error, setError] = useState<{ code: string; message: string } | null>(null);
  const [history, setHistory] = useState<SeoToolkitSummary[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [maxDepth, setMaxDepth] = useState(2);
  const [maxUrls, setMaxUrls] = useState(60);
  const [concurrency, setConcurrency] = useState(3);
  const mountedRef = useRef(true);

  const setUrl = useCallback((value: string) => {
    session.url = value;
    setUrlState(value);
    patchAppSession({ seoToolkit: { url: value, pane: session.pane } });
  }, []);

  const refreshHistory = useCallback(async () => {
    try {
      const next = await seoToolkitService.getHistory();
      if (mountedRef.current) setHistory(next);
    } catch (loadError) {
      toast.error(getErrorMessage(loadError, "Could not load SEO history."));
    } finally {
      if (mountedRef.current) setLoadingHistory(false);
    }
  }, []);

  const awaitInflight = useCallback(async (inflight: NonNullable<typeof session.inflight>) => {
    try {
      const result = await inflight.promise;
      const completed = result.report?.status === "completed" ? result.report : null;
      session.reportId = completed?.id ?? null;
      if (mountedRef.current) {
        setRun(completed);
        setError(result.error);
        void refreshHistory();
      }
    } catch (runError) {
      if (mountedRef.current) {
        setError({ code: "FAILED", message: getErrorMessage(runError, "The SEO scan failed.") });
      }
    } finally {
      if (session.inflight === inflight) session.inflight = null;
      if (mountedRef.current) {
        setRunning(false);
        setProgress(null);
      }
    }
  }, [refreshHistory]);

  useEffect(() => {
    mountedRef.current = true;
    void refreshHistory();
    if (session.inflight) void awaitInflight(session.inflight);
    else if (session.reportId) {
      seoToolkitService
        .getReport(session.reportId)
        .then((restored) => mountedRef.current && setRun(restored))
        .catch(() => {
          session.reportId = null;
        });
    }
    const unsubscribe = seoToolkitService.onProgress((event) => {
      if (session.inflight?.requestId !== event.requestId) return;
      session.inflight.step = event.step;
      if (mountedRef.current) setProgress(event);
    });
    return () => {
      mountedRef.current = false;
      unsubscribe();
    };
  }, [awaitInflight, refreshHistory]);

  const start = useCallback(
    async (mode: SeoToolkitMode) => {
      if (session.inflight) return;
      const target = url.trim();
      if (!target) {
        setError({ code: "INVALID_URL", message: "Enter a website URL." });
        return;
      }
      const requestId = crypto.randomUUID();
      const inflight = {
        requestId,
        step: null,
        promise: seoToolkitService.start(
          {
            mode,
            url: target,
            options: { maxDepth, maxUrls, concurrency, timeoutMs: 8000, checkStatus: true, respectRobots: true },
          },
          requestId
        ),
      };
      session.inflight = inflight;
      setRunning(true);
      setProgress({ requestId, step: "start" });
      setError(null);
      setRun(null);
      await awaitInflight(inflight);
    },
    [awaitInflight, concurrency, maxDepth, maxUrls, url]
  );

  const cancel = useCallback(async () => {
    if (!session.inflight) return;
    try {
      await seoToolkitService.cancel(session.inflight.requestId);
    } catch (cancelError) {
      toast.error(getErrorMessage(cancelError, "Could not stop the scan."));
    }
  }, []);

  const openReport = useCallback(
    async (id: string) => {
      try {
        const next = await seoToolkitService.getReport(id);
        setUrl(next.url);
        if (next.status === "completed" && next.report) {
          session.reportId = next.id;
          setRun(next);
          setError(null);
        } else {
          session.reportId = null;
          setRun(null);
          setError({ code: next.errorCode ?? "FAILED", message: next.errorMessage ?? "The scan failed." });
        }
        return next;
      } catch (openError) {
        toast.error(getErrorMessage(openError, "Could not open this report."));
        return null;
      }
    },
    [setUrl]
  );

  const deleteReport = useCallback(
    async (id: string) => {
      try {
        await seoToolkitService.deleteReport(id);
        if (session.reportId === id) {
          session.reportId = null;
          setRun(null);
        }
        await refreshHistory();
        toast.success("Report deleted");
      } catch (deleteError) {
        toast.error(getErrorMessage(deleteError, "Could not delete this report."));
      }
    },
    [refreshHistory]
  );

  const exportReport = useCallback(async (id: string, format: "json" | "csv" | "pdf") => {
    try {
      const file = await seoToolkitService.exportReport(id, format);
      if (format === "pdf") {
        const bytes = Uint8Array.from(atob(file.content), (c) => c.charCodeAt(0));
        const blob = new Blob([bytes], { type: "application/pdf" });
        const href = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = href;
        link.download = file.fileName;
        link.click();
        URL.revokeObjectURL(href);
        toast.success("PDF downloaded");
        return;
      }
      await navigator.clipboard.writeText(file.content);
      toast.success(`${format.toUpperCase()} report copied to the clipboard.`);
    } catch (exportError) {
      toast.error(getErrorMessage(exportError, "Could not export the report."));
    }
  }, []);

  return {
    url,
    setUrl,
    running,
    progress,
    run,
    error,
    history,
    loadingHistory,
    maxDepth,
    setMaxDepth,
    maxUrls,
    setMaxUrls,
    concurrency,
    setConcurrency,
    start,
    cancel,
    openReport,
    deleteReport,
    exportReport,
  };
}
