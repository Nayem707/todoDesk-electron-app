import type { AiUsage } from "./types";

export type UsageRange = "today" | "7d" | "30d" | "all";
export type UsageEvent = AiUsage["events"][number];

export const modelKey = (event: Pick<UsageEvent, "providerName" | "modelName">) =>
  `${event.providerName} / ${event.modelName}`;

const startOfDay = (date: Date) => {
  const start = new Date(date);
  start.setHours(0, 0, 0, 0);
  return start;
};

export function rangeStart(range: UsageRange, now = new Date()) {
  if (range === "all") {
    return null;
  }
  const start = startOfDay(now);
  if (range === "7d") {
    start.setDate(start.getDate() - 6);
  }
  if (range === "30d") {
    start.setDate(start.getDate() - 29);
  }
  return start;
}

export function filterUsage(events: UsageEvent[], range: UsageRange, model: string, now = new Date()) {
  const start = rangeStart(range, now);
  return events.filter((event) => {
    const at = new Date(event.createdAt);
    return (!start || at >= start) && (model === "all" || modelKey(event) === model);
  });
}

const tokenTotal = (event: UsageEvent) =>
  event.inputTokens === null && event.outputTokens === null ? 0 : (event.inputTokens ?? 0) + (event.outputTokens ?? 0);

export interface UsageBucket {
  key: string;
  label: string;
  tokens: number;
  requests: number;
  models: { key: string; tokens: number }[];
}

export function usageBuckets(events: UsageEvent[], range: UsageRange, now = new Date()) {
  const hourly = range === "today";
  const start = rangeStart(range, now) ?? (events[0] ? startOfDay(new Date(events[0].createdAt)) : startOfDay(now));
  const buckets = new Map<string, UsageBucket>();
  const cursor = new Date(start);
  const end = hourly ? new Date(start.getTime() + 24 * 60 * 60 * 1000) : startOfDay(now);
  if (!hourly) {
    end.setDate(end.getDate() + 1);
  }

  while (cursor < end) {
    const key = hourly
      ? `${cursor.getFullYear()}-${cursor.getMonth()}-${cursor.getDate()}-${cursor.getHours()}`
      : `${cursor.getFullYear()}-${cursor.getMonth()}-${cursor.getDate()}`;
    buckets.set(key, {
      key,
      label: hourly ? `${String(cursor.getHours()).padStart(2, "0")}:00` : `${cursor.getMonth() + 1}/${cursor.getDate()}`,
      tokens: 0,
      requests: 0,
      models: [],
    });
    if (hourly) {
      cursor.setHours(cursor.getHours() + 1);
    } else {
      cursor.setDate(cursor.getDate() + 1);
    }
  }

  for (const event of events) {
    const at = new Date(event.createdAt);
    const key = hourly
      ? `${at.getFullYear()}-${at.getMonth()}-${at.getDate()}-${at.getHours()}`
      : `${at.getFullYear()}-${at.getMonth()}-${at.getDate()}`;
    const bucket = buckets.get(key);
    if (!bucket) {
      continue;
    }
    const tokens = tokenTotal(event);
    const name = modelKey(event);
    bucket.tokens += tokens;
    bucket.requests += 1;
    const row = bucket.models.find((item) => item.key === name);
    if (row) {
      row.tokens += tokens;
    } else {
      bucket.models.push({ key: name, tokens });
    }
  }

  return [...buckets.values()];
}

export function summarizeUsage(events: UsageEvent[]) {
  const durations = events.map((event) => event.durationMs).filter(Number.isFinite);
  const priced = events.filter((event) => event.costUsd !== null);
  const tokenEvents = events.filter((event) => event.inputTokens !== null || event.outputTokens !== null);
  const byModel = new Map<
    string,
    {
      key: string;
      providerName: string;
      modelName: string;
      requests: number;
      succeeded: number;
      inputTokens: number | null;
      outputTokens: number | null;
      peakInput: number | null;
    }
  >();

  for (const event of events) {
    const key = modelKey(event);
    const row = byModel.get(key) ?? {
      key,
      providerName: event.providerName,
      modelName: event.modelName,
      requests: 0,
      succeeded: 0,
      inputTokens: null,
      outputTokens: null,
      peakInput: null,
    };
    row.requests += 1;
    row.succeeded += event.success ? 1 : 0;
    if (event.inputTokens !== null) {
      row.inputTokens = (row.inputTokens ?? 0) + event.inputTokens;
      row.peakInput = Math.max(row.peakInput ?? 0, event.inputTokens);
    }
    if (event.outputTokens !== null) {
      row.outputTokens = (row.outputTokens ?? 0) + event.outputTokens;
    }
    byModel.set(key, row);
  }

  return {
    total: events.length,
    succeeded: events.filter((event) => event.success).length,
    failed: events.filter((event) => !event.success).length,
    averageMs: durations.length ? Math.round(durations.reduce((sum, value) => sum + value, 0) / durations.length) : null,
    inputTokens: tokenEvents.length ? tokenEvents.reduce((sum, event) => sum + (event.inputTokens ?? 0), 0) : null,
    outputTokens: tokenEvents.length ? tokenEvents.reduce((sum, event) => sum + (event.outputTokens ?? 0), 0) : null,
    tokenRequests: tokenEvents.length,
    costUsd: priced.length ? priced.reduce((sum, event) => sum + (event.costUsd ?? 0), 0) : null,
    costRequests: priced.length,
    models: [...byModel.values()].sort((a, b) => b.requests - a.requests),
  };
}
