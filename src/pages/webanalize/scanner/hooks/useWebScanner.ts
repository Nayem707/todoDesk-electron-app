import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { patchAppSession } from "../../../../session/sessionClient";
import { webScannerService } from "../services/webScannerService";
import type {
  WebScan,
  WebScanError,
  WebScanResult,
  WebScanStep,
  WebScanSummary,
} from "../types/webScanner";
import { getErrorMessage } from "../../../../utils/errors";

const session: {
  url: string;
  pane: string;
  scanId: string | null;
  inflight: { requestId: string; step: WebScanStep | null; promise: Promise<WebScanResult> } | null;
} = { url: "", pane: "scan", scanId: null, inflight: null };

export function restoreWebScannerSession(input?: { url?: string; pane?: string } | null) {
  if (typeof input?.url === "string") {
    session.url = input.url;
  }
  if (input?.pane === "scan" || input?.pane === "history") {
    session.pane = input.pane;
  }
}

export function getWebScannerPane() {
  return session.pane;
}

export function setWebScannerPane(pane: string) {
  session.pane = pane;
  patchAppSession({ webScanner: { pane, url: session.url } });
}

export function useWebScanner() {
  const [url, setUrlState] = useState(session.url);
  const [running, setRunning] = useState(Boolean(session.inflight));
  const [step, setStep] = useState<WebScanStep | null>(session.inflight?.step ?? null);
  const [scan, setScan] = useState<WebScan | null>(null);
  const [error, setError] = useState<WebScanError | null>(null);
  const [history, setHistory] = useState<WebScanSummary[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(true);
  const mountedRef = useRef(true);

  const setUrl = useCallback((value: string) => {
    session.url = value;
    setUrlState(value);
    patchAppSession({ webScanner: { url: value, pane: session.pane } });
  }, []);

  const refreshHistory = useCallback(async () => {
    try {
      const next = await webScannerService.getHistory();
      if (mountedRef.current) {
        setHistory(next);
      }
    } catch (loadError) {
      toast.error(getErrorMessage(loadError, "Could not load scan history."));
    } finally {
      if (mountedRef.current) {
        setLoadingHistory(false);
      }
    }
  }, []);

  const awaitInflight = useCallback(
    async (inflight: NonNullable<typeof session.inflight>) => {
      try {
        const result = await inflight.promise;
        const completed = result.scan?.status === "completed" ? result.scan : null;
        session.scanId = completed?.id ?? null;
        if (mountedRef.current) {
          setScan(completed);
          setError(result.error);
          void refreshHistory();
        }
      } catch (scanError) {
        if (mountedRef.current) {
          setError({
            code: "SCAN_FAILED",
            message: getErrorMessage(scanError, "The web scan failed."),
          });
        }
      } finally {
        if (session.inflight === inflight) {
          session.inflight = null;
        }
        if (mountedRef.current) {
          setRunning(false);
          setStep(null);
        }
      }
    },
    [refreshHistory]
  );

  useEffect(() => {
    mountedRef.current = true;
    void refreshHistory();
    if (session.inflight) {
      void awaitInflight(session.inflight);
    } else if (session.scanId) {
      webScannerService
        .getScan(session.scanId)
        .then((restored) => mountedRef.current && setScan(restored))
        .catch(() => {
          session.scanId = null;
        });
    }
    const unsubscribe = webScannerService.onProgress((event) => {
      if (session.inflight?.requestId !== event.requestId) {
        return;
      }
      session.inflight.step = event.step;
      if (mountedRef.current) {
        setStep(event.step);
      }
    });
    return () => {
      mountedRef.current = false;
      unsubscribe();
    };
  }, [awaitInflight, refreshHistory]);

  const start = useCallback(async () => {
    if (session.inflight) {
      return;
    }
    const target = url.trim();
    if (!target) {
      setError({ code: "INVALID_URL", message: "Enter a website URL to scan." });
      return;
    }
    const requestId = crypto.randomUUID();
    const inflight = {
      requestId,
      step: null as WebScanStep | null,
      promise: webScannerService.start(target, requestId),
    };
    session.inflight = inflight;
    setRunning(true);
    setStep(null);
    setError(null);
    setScan(null);
    await awaitInflight(inflight);
  }, [awaitInflight, url]);

  const cancel = useCallback(async () => {
    const inflight = session.inflight;
    if (!inflight) {
      return;
    }
    try {
      await webScannerService.cancel(inflight.requestId);
    } catch (cancelError) {
      toast.error(getErrorMessage(cancelError, "Could not stop the scan."));
    }
  }, []);

  const openScan = useCallback(
    async (id: string) => {
      try {
        const next = await webScannerService.getScan(id);
        setUrl(next.url);
        if (next.status === "completed" && next.report) {
          session.scanId = next.id;
          setScan(next);
          setError(null);
        } else {
          session.scanId = null;
          setScan(null);
          setError({
            code: next.errorCode ?? "SCAN_FAILED",
            message: next.errorMessage ?? "The scan failed.",
          });
        }
        return next;
      } catch (openError) {
        toast.error(getErrorMessage(openError, "Could not open this scan."));
        return null;
      }
    },
    [setUrl]
  );

  const deleteScan = useCallback(
    async (id: string) => {
      try {
        await webScannerService.deleteScan(id);
        if (session.scanId === id) {
          session.scanId = null;
          setScan(null);
        }
        await refreshHistory();
        toast.success("Scan deleted");
      } catch (deleteError) {
        toast.error(getErrorMessage(deleteError, "Could not delete this scan."));
      }
    },
    [refreshHistory]
  );

  const exportReport = useCallback(async (id: string, format: "json" | "csv" | "txt") => {
    try {
      const file = await webScannerService.exportReport(id, format);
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
    step,
    scan,
    error,
    history,
    loadingHistory,
    start,
    cancel,
    openScan,
    deleteScan,
    exportReport,
  };
}
