import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { patchAppSession } from "../../../session/sessionClient";
import { scannerService } from "../services/scannerService";
import type {
  EngineStatus,
  QuarantineItem,
  ScanError,
  ScanJob,
  ScanProgressEvent,
  ScanStartResult,
  ScanStep,
  ScanSummary,
} from "../types/scanner";
import { getErrorMessage } from "../../../utils/errors";

const session: {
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
    session.pane = input.pane;
  }
}

export function getMalwareScannerPane() {
  return session.pane;
}

export function setMalwareScannerPane(pane: string) {
  session.pane = pane;
  patchAppSession({ scanner: { pane } });
}

export function useScanner() {
  const [paths, setPathsState] = useState<string[]>(session.paths);
  const [running, setRunning] = useState(Boolean(session.inflight));
  const [step, setStep] = useState<ScanStep | null>(session.inflight?.step ?? null);
  const [progress, setProgress] = useState<ScanProgressEvent | null>(
    session.inflight?.progress ?? null
  );
  const [scan, setScan] = useState<ScanJob | null>(null);
  const [error, setError] = useState<ScanError | null>(null);
  const [history, setHistory] = useState<ScanSummary[]>([]);
  const [quarantine, setQuarantine] = useState<QuarantineItem[]>([]);
  const [engine, setEngine] = useState<EngineStatus | null>(null);
  const [loadingHistory, setLoadingHistory] = useState(true);
  const mountedRef = useRef(true);

  const setPaths = useCallback((next: string[]) => {
    session.paths = next;
    setPathsState(next);
  }, []);

  const refreshHistory = useCallback(async () => {
    try {
      const [scans, items, status] = await Promise.all([
        scannerService.list(),
        scannerService.listQuarantine(),
        scannerService.getEngineStatus(),
      ]);
      if (mountedRef.current) {
        setHistory(scans);
        setQuarantine(items);
        setEngine(status);
      }
    } catch (loadError) {
      toast.error(getErrorMessage(loadError, "Could not load scanner data."));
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
          setError({ code: "SCAN_FAILED", message: getErrorMessage(scanError, "The scan failed.") });
        }
      } finally {
        if (session.inflight === inflight) {
          session.inflight = null;
        }
        if (mountedRef.current) {
          setRunning(false);
          setStep(null);
          setProgress(null);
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
    }
    if (session.scanId && !session.inflight) {
      void scannerService
        .get(session.scanId)
        .then((job) => {
          if (mountedRef.current) {
            setScan(job);
          }
        })
        .catch(() => {
          session.scanId = null;
        });
    }
    const unsubscribe = scannerService.onProgress((event) => {
      if (!session.inflight || session.inflight.requestId !== event.requestId) {
        return;
      }
      session.inflight.step = event.step;
      session.inflight.progress = event;
      if (mountedRef.current) {
        setStep(event.step);
        setProgress(event);
      }
    });
    return () => {
      mountedRef.current = false;
      unsubscribe();
    };
  }, [awaitInflight, refreshHistory]);

  const pickFiles = useCallback(async () => {
    try {
      const result = await scannerService.pickTargets("files");
      if (!result.cancelled) {
        setPaths(result.paths);
      }
    } catch (pickError) {
      toast.error(getErrorMessage(pickError, "Could not open the file picker."));
    }
  }, [setPaths]);

  const pickDirectory = useCallback(async () => {
    try {
      const result = await scannerService.pickTargets("directory");
      if (!result.cancelled) {
        setPaths(result.paths);
      }
    } catch (pickError) {
      toast.error(getErrorMessage(pickError, "Could not open the folder picker."));
    }
  }, [setPaths]);

  const start = useCallback(async () => {
    if (session.inflight) {
      return;
    }
    if (!session.paths.length) {
      toast.message("Choose files or a folder to scan.");
      return;
    }
    const requestId = crypto.randomUUID();
    setError(null);
    setScan(null);
    setRunning(true);
    setStep("enumerating");
    const promise = scannerService.start(session.paths, requestId);
    session.inflight = { requestId, step: "enumerating", progress: null, promise };
    await awaitInflight(session.inflight);
  }, [awaitInflight]);

  const cancel = useCallback(async () => {
    const requestId = session.inflight?.requestId;
    if (!requestId) {
      return;
    }
    try {
      await scannerService.cancel(requestId);
    } catch (cancelError) {
      toast.error(getErrorMessage(cancelError, "Could not cancel the scan."));
    }
  }, []);

  const openScan = useCallback(async (id: string) => {
    try {
      const job = await scannerService.get(id);
      session.scanId = job.id;
      setScan(job);
      setError(
        job.status === "failed" && job.errorMessage
          ? { code: job.errorCode || "SCAN_FAILED", message: job.errorMessage }
          : null
      );
      return true;
    } catch (openError) {
      toast.error(getErrorMessage(openError, "Could not open that scan."));
      return false;
    }
  }, []);

  const deleteScan = useCallback(
    async (id: string) => {
      try {
        await scannerService.deleteScan(id);
        if (session.scanId === id) {
          session.scanId = null;
          setScan(null);
        }
        await refreshHistory();
      } catch (deleteError) {
        toast.error(getErrorMessage(deleteError, "Could not delete that scan."));
      }
    },
    [refreshHistory]
  );

  const exportReport = useCallback(async (id: string) => {
    try {
      const report = await scannerService.exportReport(id);
      await navigator.clipboard.writeText(report.content);
      toast.success("Report copied to the clipboard.");
    } catch (exportError) {
      toast.error(getErrorMessage(exportError, "Could not export the report."));
    }
  }, []);

  const quarantineFile = useCallback(
    async (file: {
      path: string;
      sha256: string;
      verdict: string;
      severity: string | null;
      detections: unknown[];
    }) => {
      try {
        await scannerService.quarantine({
          filePath: file.path,
          scanId: session.scanId,
          sha256: file.sha256,
          verdict: file.verdict,
          severity: file.severity,
          detections: file.detections,
        });
        toast.success("File moved to quarantine.");
        await refreshHistory();
        if (session.scanId) {
          const job = await scannerService.get(session.scanId);
          setScan(job);
        }
      } catch (quarantineError) {
        toast.error(getErrorMessage(quarantineError, "Could not quarantine that file."));
      }
    },
    [refreshHistory]
  );

  const restoreItem = useCallback(
    async (id: string) => {
      try {
        const result = await scannerService.restoreQuarantine(id);
        toast.success(`Restored to ${result.restoredPath}`);
        await refreshHistory();
      } catch (restoreError) {
        toast.error(getErrorMessage(restoreError, "Could not restore that file."));
      }
    },
    [refreshHistory]
  );

  const deleteQuarantineItem = useCallback(
    async (id: string) => {
      try {
        await scannerService.deleteQuarantine(id);
        toast.success("Quarantined file deleted permanently.");
        await refreshHistory();
      } catch (deleteError) {
        toast.error(getErrorMessage(deleteError, "Could not delete that quarantined file."));
      }
    },
    [refreshHistory]
  );

  return {
    paths,
    setPaths,
    running,
    step,
    progress,
    scan,
    error,
    history,
    quarantine,
    engine,
    loadingHistory,
    pickFiles,
    pickDirectory,
    start,
    cancel,
    openScan,
    deleteScan,
    exportReport,
    quarantineFile,
    restoreItem,
    deleteQuarantineItem,
  };
}
