import { patchAppSession } from "../../../session/sessionClient";
import type { TraceError, TraceHop, TraceResponse, TraceResult } from "./types/traceroute";

export interface LiveTrace {
  destination: string | null;
  resolvedIp: string | null;
  hops: TraceHop[];
  startedAt: number;
}

export interface TraceInflight extends LiveTrace {
  requestId: string;
  promise: Promise<TraceResponse>;
}

export const tracerouteSession: {
  url: string;
  pane: string;
  traceId: string | null;
  inflight: TraceInflight | null;
  result: TraceResult | null;
  error: TraceError | null;
} = { url: "", pane: "trace", traceId: null, inflight: null, result: null, error: null };

export function restoreTracerouteSession(input?: { url?: string; pane?: string } | null) {
  if (typeof input?.url === "string") {
    tracerouteSession.url = input.url;
  }
  if (input?.pane === "trace" || input?.pane === "history") {
    tracerouteSession.pane = input.pane;
  }
}

export function getTraceroutePane() {
  return tracerouteSession.pane;
}

export function setTraceroutePane(pane: string) {
  tracerouteSession.pane = pane;
  patchAppSession({ traceroute: { pane, url: tracerouteSession.url } });
}
