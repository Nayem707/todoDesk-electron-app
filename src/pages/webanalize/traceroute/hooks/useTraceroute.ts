import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { patchAppSession } from "../../../../session/sessionClient";
import { tracerouteService } from "../services/tracerouteService";
import type {
  TraceError,
  TraceHop,
  TraceRecord,
  TraceResponse,
  TraceResult,
  TraceSummary,
} from "../types/traceroute";
import { getErrorMessage } from "../../../../utils/errors";

export interface LiveTrace {
  destination: string | null;
  resolvedIp: string | null;
  hops: TraceHop[];
  startedAt: number;
}

interface Inflight extends LiveTrace {
  requestId: string;
  promise: Promise<TraceResponse>;
}

/**
 * Module-level so a running trace (and the last result) survive switching tools or pages while
 * the main process keeps tracing.
 */
const session: {
  url: string;
  pane: string;
  traceId: string | null;
  inflight: Inflight | null;
  result: TraceResult | null;
  error: TraceError | null;
} = { url: "", pane: "trace", traceId: null, inflight: null, result: null, error: null };

export function restoreTracerouteSession(input?: { url?: string; pane?: string } | null) {
  if (typeof input?.url === "string") {
    session.url = input.url;
  }
  if (input?.pane === "trace" || input?.pane === "history") {
    session.pane = input.pane;
  }
}

export function getTraceroutePane() {
  return session.pane;
}

export function setTraceroutePane(pane: string) {
  session.pane = pane;
  patchAppSession({ traceroute: { pane, url: session.url } });
}

function snapshot(inflight: Inflight | null): LiveTrace | null {
  return inflight
    ? {
        destination: inflight.destination,
        resolvedIp: inflight.resolvedIp,
        hops: inflight.hops,
        startedAt: inflight.startedAt,
      }
    : null;
}

export function useTraceroute() {
  const [url, setUrlState] = useState(session.url);
  const [live, setLive] = useState<LiveTrace | null>(() => snapshot(session.inflight));
  const [result, setResult] = useState<TraceResult | null>(session.result);
  const [error, setError] = useState<TraceError | null>(session.error);
  const [history, setHistory] = useState<TraceSummary[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(true);
  const mountedRef = useRef(true);

  const setUrl = useCallback((value: string) => {
    session.url = value;
    setUrlState(value);
    patchAppSession({ traceroute: { url: value, pane: session.pane } });
  }, []);

  const finish = useCallback((next: { result: TraceResult | null; error: TraceError | null }) => {
    session.result = next.result;
    session.error = next.error;
    if (mountedRef.current) {
      setResult(next.result);
      setError(next.error);
    }
  }, []);

  const refreshHistory = useCallback(async () => {
    try {
      const next = await tracerouteService.getHistory();
      if (mountedRef.current) {
        setHistory(next);
      }
    } catch (loadError) {
      toast.error(getErrorMessage(loadError, "Could not load traceroute history."));
    } finally {
      if (mountedRef.current) {
        setLoadingHistory(false);
      }
    }
  }, []);

  const awaitInflight = useCallback(
    async (inflight: Inflight) => {
      try {
        const response = await inflight.promise;
        session.traceId = response.trace?.id ?? null;
        finish({ result: response.result, error: response.error });
        if (mountedRef.current) {
          void refreshHistory();
        }
      } catch (traceError) {
        finish({
          result: null,
          error: { code: "TRACE_FAILED", message: getErrorMessage(traceError, "The trace failed.") },
        });
      } finally {
        if (session.inflight === inflight) {
          session.inflight = null;
        }
        if (mountedRef.current) {
          setLive(null);
        }
      }
    },
    [finish, refreshHistory]
  );

  useEffect(() => {
    mountedRef.current = true;
    void refreshHistory();
    if (session.inflight) {
      void awaitInflight(session.inflight);
    }

    const unsubscribe = tracerouteService.onProgress((event) => {
      const inflight = session.inflight;
      if (inflight?.requestId !== event.requestId) {
        return;
      }
      if (event.type === "resolved") {
        inflight.destination = event.destination;
        inflight.resolvedIp = event.resolvedIp;
      } else {
        inflight.hops = [...inflight.hops.filter((hop) => hop.number !== event.hop.number), event.hop].sort(
          (a, b) => a.number - b.number
        );
      }
      if (mountedRef.current) {
        setLive(snapshot(inflight));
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
      finish({ result: null, error: { code: "INVALID_URL", message: "Enter a website or domain to trace." } });
      return;
    }
    const requestId = crypto.randomUUID();
    const inflight: Inflight = {
      requestId,
      destination: null,
      resolvedIp: null,
      hops: [],
      startedAt: Date.now(),
      promise: tracerouteService.start(target, requestId),
    };
    session.inflight = inflight;
    session.traceId = null;
    finish({ result: null, error: null });
    setLive(snapshot(inflight));
    await awaitInflight(inflight);
  }, [awaitInflight, finish, url]);

  const cancel = useCallback(async () => {
    const inflight = session.inflight;
    if (!inflight) {
      return;
    }
    try {
      await tracerouteService.cancel(inflight.requestId);
    } catch (cancelError) {
      toast.error(getErrorMessage(cancelError, "Could not cancel the trace."));
    }
  }, []);

  const openTrace = useCallback(
    async (id: string) => {
      try {
        const record: TraceRecord = await tracerouteService.getTrace(id);
        setUrl(record.target);
        session.traceId = record.id;
        if (record.status === "completed" && record.result) {
          finish({
            result: record.result,
            error:
              record.errorCode && record.errorMessage
                ? { code: record.errorCode, message: record.errorMessage }
                : null,
          });
        } else {
          finish({
            result: null,
            error: {
              code: record.errorCode ?? "TRACE_FAILED",
              message: record.errorMessage ?? "The trace failed.",
            },
          });
        }
        return record;
      } catch (openError) {
        toast.error(getErrorMessage(openError, "Could not open this traceroute."));
        return null;
      }
    },
    [finish, setUrl]
  );

  const deleteTrace = useCallback(
    async (id: string) => {
      try {
        await tracerouteService.deleteTrace(id);
        if (session.traceId === id) {
          session.traceId = null;
          finish({ result: null, error: null });
        }
        await refreshHistory();
        toast.success("Traceroute deleted");
      } catch (deleteError) {
        toast.error(getErrorMessage(deleteError, "Could not delete this traceroute."));
      }
    },
    [finish, refreshHistory]
  );

  return {
    url,
    setUrl,
    running: live !== null,
    live,
    result,
    error,
    history,
    loadingHistory,
    start,
    cancel,
    openTrace,
    deleteTrace,
  };
}
