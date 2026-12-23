import type { TraceProgressEvent, TraceRecord, TraceResponse, TraceSummary } from "../types/traceroute";
import { unwrap } from "../../../../utils/errors";

function api() {
  if (!window.tracerouteAPI) {
    throw new Error("Traceroute is unavailable. Restart the application.");
  }
  return window.tracerouteAPI;
}

export const tracerouteService = {
  start: (target: string, requestId: string): Promise<TraceResponse> =>
    unwrap(api().start(target, requestId)),
  cancel: (requestId: string) => unwrap(api().cancel(requestId)),
  getHistory: (): Promise<TraceSummary[]> => unwrap(api().getHistory()),
  getTrace: (id: string): Promise<TraceRecord> => unwrap(api().getTrace(id)),
  deleteTrace: (id: string) => unwrap(api().deleteTrace(id)),
  onProgress: (callback: (event: TraceProgressEvent) => void) => api().onProgress(callback),
};
