import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  ArrowRightLeft,
  BarChart3,
  CalendarDays,
  CalendarRange,
  CheckCircle2,
  Clock,
  Coins,
  Cpu,
  Gauge,
  Layers,
  Loader2,
  RefreshCw,
  Send,
  Sparkles,
  Sun,
  Trash2,
  XCircle,
  type LucideIcon,
} from "lucide-react";
import { ConfirmDialog } from "../../../components/ui/ConfirmDialog";
import { FilterDropdown } from "../../../components/ui/FilterDropdown";
import { cn } from "../../../utils/cn";
import { formatDateTime } from "../../../utils/dates";
import { getErrorMessage } from "../../../utils/errors";
import { aiConfigService } from "./aiConfigService";
import type { AiConfigSnapshot, AiUsage } from "./types";
import { CARD, MUTED, SECONDARY, StatusDot } from "./ui";
import type { AiConfigState } from "./useAiConfig";
import { filterUsage, modelKey, rangeStart, summarizeUsage, usageBuckets, type UsageRange } from "./usageStats";

const DATE_ITEMS = [
  { id: "today" as const, label: "Today", icon: Sun },
  { id: "7d" as const, label: "7 days", icon: CalendarDays },
  { id: "30d" as const, label: "30 days", icon: CalendarRange },
  { id: "all" as const, label: "All time", icon: Layers },
];
const MODEL_COLORS = ["#0d7470", "#3b82f6", "#d97706", "#7c3aed", "#e11d48", "#64748b"];

const seconds = (ms: number | null) => (ms === null ? "—" : `${(ms / 1000).toFixed(1)}s`);
const tokens = (input: number | null, output: number | null) =>
  input === null && output === null ? "Unavailable" : ((input ?? 0) + (output ?? 0)).toLocaleString();
const cost = (usd: number | null) => (usd === null ? "Unavailable" : `$${usd < 0.01 ? usd.toFixed(4) : usd.toFixed(2)}`);

function contextLimit(config: AiConfigSnapshot, providerName: string, modelName: string) {
  const provider = config.providers.find((item) => item.name === providerName);
  return (
    config.models.find((model) => model.displayName === modelName && (!provider || model.providerId === provider.id))
      ?.contextWindow ?? null
  );
}

function UsageRing({
  ratio,
  percent,
  used,
  limit,
}: {
  ratio: number;
  percent: string;
  used: string;
  limit: string;
}) {
  const size = 168;
  const stroke = 14;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  return (
    <div className="flex flex-col items-center py-2">
      <p className="text-sm font-semibold text-[rgb(var(--accent))]">{percent}</p>
      <div className="relative mt-2" style={{ width: size, height: size }}>
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90" aria-hidden="true">
          <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="rgb(var(--border))" strokeWidth={stroke} />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="rgb(var(--accent))"
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={circumference * (1 - ratio)}
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-3xl font-semibold tabular-nums">{percent}</span>
          <span className={cn("text-sm", MUTED)}>Used</span>
        </div>
      </div>
      <p className="mt-3 text-sm font-medium">Context</p>
      <p className={cn("text-xs tabular-nums", MUTED)}>
        {used} / {limit}
      </p>
    </div>
  );
}

function UsageChart({ buckets, modelOrder }: { buckets: ReturnType<typeof usageBuckets>; modelOrder: string[] }) {
  const max = Math.max(1, ...buckets.map((bucket) => bucket.tokens));
  const color = (key: string) => MODEL_COLORS[Math.max(0, modelOrder.indexOf(key)) % MODEL_COLORS.length];
  const labelEvery = buckets.length > 16 ? Math.ceil(buckets.length / 8) : 1;

  return (
    <div>
      <div className="flex h-44 items-end gap-1 overflow-x-auto pb-1">
        {buckets.map((bucket, index) => (
          <div key={bucket.key} className="flex h-full min-w-2 flex-1 flex-col" title={`${bucket.label}: ${bucket.tokens.toLocaleString()} tokens · ${bucket.requests} requests`}>
            <div className="flex min-h-0 flex-1 items-end">
              <div className="flex w-full flex-col-reverse overflow-hidden rounded-full" style={{ height: `${Math.max(bucket.tokens ? 4 : 0, (bucket.tokens / max) * 100)}%` }}>
                {(bucket.models.length ? bucket.models : [{ key: "", tokens: 0 }]).map((slice) => (
                  <div
                    key={slice.key || "empty"}
                    className="w-full"
                    style={{
                      height: bucket.tokens ? `${(slice.tokens / bucket.tokens) * 100}%` : "0%",
                      background: slice.key ? color(slice.key) : "transparent",
                    }}
                  />
                ))}
              </div>
            </div>
            <span className={cn("mt-1 h-4 truncate text-center text-[10px]", MUTED)}>
              {index % labelEvery === 0 || index === buckets.length - 1 ? bucket.label : ""}
            </span>
          </div>
        ))}
      </div>
      {modelOrder.length > 1 ? (
        <ul className="mt-3 flex flex-wrap gap-3">
          {modelOrder.map((key) => (
            <li key={key} className={cn("flex items-center gap-1.5 text-xs", MUTED)}>
              <span className="h-2 w-2 rounded-full" style={{ background: color(key) }} />
              {key}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

export function UsagePanel({ config, state }: { config: AiConfigSnapshot; state: AiConfigState }) {
  const [usage, setUsage] = useState<AiUsage | null>(null);
  const [error, setError] = useState("");
  const [checking, setChecking] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [range, setRange] = useState<UsageRange>("7d");
  const [model, setModel] = useState("all");

  const load = useCallback(async () => {
    try {
      setUsage(await aiConfigService.getUsage());
      setError("");
    } catch (loadError) {
      setError(getErrorMessage(loadError, "Could not load AI usage."));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const refresh = async () => {
    setChecking(true);
    await Promise.allSettled(config.providers.filter((p) => p.enabled).map((p) => aiConfigService.testProvider(p.id)));
    await Promise.all([state.reload(), load()]);
    setChecking(false);
  };

  const purposeLabel = (id: string) => config.purposes.find((p) => p.id === id)?.label ?? id;
  const events = usage?.events ?? [];
  const modelItems = useMemo(() => {
    const keys = [...new Set(events.map(modelKey))];
    return [{ id: "all", label: "All models", icon: Cpu }, ...keys.map((key) => ({ id: key, label: key, icon: Cpu }))];
  }, [events]);
  const selectedModel = modelItems.some((item) => item.id === model) ? model : "all";
  const visible = useMemo(() => filterUsage(events, range, selectedModel), [events, range, selectedModel]);
  const summary = useMemo(() => summarizeUsage(visible), [visible]);
  const buckets = useMemo(() => usageBuckets(visible, range), [visible, range]);
  const modelOrder = summary.models.map((row) => row.key);
  const start = rangeStart(range);
  const fallbacks = (usage?.fallbacks ?? []).filter((item) => {
    const matchesModel = selectedModel === "all" || item.to === selectedModel;
    return (!start || new Date(item.createdAt) >= start) && matchesModel;
  });
  const contextRows = summary.models.map((row) => ({
    ...row,
    limit: contextLimit(config, row.providerName, row.modelName),
  }));
  const contextUsed = contextRows.some((row) => row.peakInput !== null)
    ? contextRows.reduce((sum, row) => sum + (row.peakInput ?? 0), 0)
    : null;
  const contextCap = contextRows.some((row) => row.limit)
    ? contextRows.reduce((sum, row) => sum + (row.limit ?? 0), 0)
    : null;
  const contextRatio = contextCap && contextUsed !== null ? Math.min(1, contextUsed / contextCap) : 0;
  const contextPercent =
    contextCap && contextUsed !== null
      ? contextRatio > 0 && contextRatio < 0.01
        ? `${(contextRatio * 100).toFixed(1)}%`
        : `${Math.round(contextRatio * 100)}%`
      : "—";

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <FilterDropdown items={DATE_ITEMS} value={range} onChange={setRange} ariaLabel="Filter usage by date" className="w-36" />
          <FilterDropdown items={modelItems} value={selectedModel} onChange={setModel} ariaLabel="Filter usage by model" className="w-56" />
        </div>
        <div className="flex gap-2">
          <button type="button" className={SECONDARY} disabled={!usage?.total} onClick={() => setConfirm(true)}>
            <Trash2 size={14} /> Clear history
          </button>
          <button type="button" className={SECONDARY} disabled={checking} onClick={() => void refresh()}>
            {checking ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />} Refresh status
          </button>
        </div>
      </div>

      {error ? (
        <p role="alert" className="text-sm text-[rgb(var(--danger))]">
          {error}
        </p>
      ) : !usage ? (
        <div className="h-40 animate-pulse rounded-2xl bg-black/10 dark:bg-white/10" />
      ) : usage.total === 0 ? (
        <section className={cn(CARD, "text-sm", MUTED)}>No AI requests have been made yet.</section>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-6">
            {(
              [
                [Send, "Requests", summary.total.toLocaleString()],
                [CheckCircle2, "Successful", summary.succeeded.toLocaleString()],
                [XCircle, "Failed", summary.failed.toLocaleString()],
                [Clock, "Avg response", seconds(summary.averageMs)],
                [Sparkles, "Tokens", tokens(summary.inputTokens, summary.outputTokens), summary.tokenRequests ? `${summary.tokenRequests} requests reported` : ""],
                [Coins, "Est. cost", cost(summary.costUsd), summary.costRequests ? `${summary.costRequests} priced requests` : "No pricing data"],
              ] as [LucideIcon, string, string, string?][]
            ).map(([Icon, label, value, hint]) => (
              <div key={label} className="rounded-xl border border-[rgb(var(--border))] bg-[rgb(var(--surface))] p-3">
                <p className={cn("flex items-center gap-1.5 text-xs", MUTED)}>
                  <Icon size={13} aria-hidden="true" />
                  {label}
                </p>
                <p className="mt-1 text-base font-semibold tabular-nums">{value}</p>
                {hint ? <p className={cn("text-[11px]", MUTED)}>{hint}</p> : null}
              </div>
            ))}
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <section className={CARD}>
              <h3 className="flex items-center gap-1.5 text-sm font-semibold">
                <Gauge size={15} aria-hidden="true" />
                Usage progress
              </h3>
              <UsageRing
                ratio={contextRatio}
                percent={contextPercent}
                used={contextUsed === null ? "Usage unavailable" : contextUsed.toLocaleString()}
                limit={contextCap ? `${contextCap.toLocaleString()} limit` : "limit not set"}
              />
            </section>

            <section className={CARD}>
              <div className="flex items-baseline justify-between gap-3">
                <h3 className="flex items-center gap-1.5 text-sm font-semibold">
                  <BarChart3 size={15} aria-hidden="true" />
                  Token usage
                </h3>
                <p className={cn("text-xs", MUTED)}>{range === "today" ? "By hour" : "By day"}</p>
              </div>
              {visible.length === 0 ? (
                <p className={cn("mt-3 text-sm", MUTED)}>No requests in this date range.</p>
              ) : (
                <div className="mt-4">
                  <UsageChart buckets={buckets} modelOrder={modelOrder} />
                </div>
              )}
            </section>
          </div>

          <section className={CARD}>
            <h3 className="flex items-center gap-1.5 text-sm font-semibold">
              <Cpu size={15} aria-hidden="true" />
              Models
            </h3>
            {contextRows.length === 0 ? (
              <p className={cn("mt-3 text-sm", MUTED)}>No model usage in this range.</p>
            ) : (
              <ul className="mt-4 space-y-3">
                {contextRows.map((row) => {
                  const used = row.peakInput;
                  const ratio = row.limit && used !== null ? Math.min(1, used / row.limit) : 0;
                  return (
                    <li key={row.key}>
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <p className="flex min-w-0 items-center gap-1.5 text-sm font-medium">
                          <Sparkles size={14} className="shrink-0 text-[rgb(var(--accent))]" aria-hidden="true" />
                          <span className="truncate">{row.key}</span>
                        </p>
                        <p className={cn("text-xs tabular-nums", MUTED)}>
                          {row.succeeded}/{row.requests} requests · {tokens(row.inputTokens, row.outputTokens)} tokens
                        </p>
                      </div>
                      <div className="mt-1.5 flex items-center justify-between gap-3 text-xs">
                        <span className={MUTED}>Context</span>
                        <span className="tabular-nums">
                          {used === null ? "Usage unavailable" : used.toLocaleString()}
                          {" / "}
                          {row.limit ? `${row.limit.toLocaleString()} limit` : "limit not set"}
                        </span>
                      </div>
                      <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-black/10 dark:bg-white/10">
                        <div className="h-full rounded-full bg-[rgb(var(--accent))]" style={{ width: `${ratio * 100}%` }} />
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section className={CARD}>
            <h3 className="flex items-center gap-1.5 text-sm font-semibold">
              <ArrowRightLeft size={15} aria-hidden="true" />
              Fallback history
            </h3>
            {fallbacks.length === 0 ? <p className={cn("mt-2 text-sm", MUTED)}>No fallbacks in this range.</p> : null}
            <ul className="mt-2 divide-y divide-[rgb(var(--border))]">
              {fallbacks.map((item) => (
                <li key={item.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                  <div className="min-w-0">
                    <p className="flex items-center gap-1.5 truncate">
                      <ArrowRightLeft size={13} className={MUTED} aria-hidden="true" />
                      {item.from} → {item.to}
                    </p>
                    <p className={cn("text-xs", MUTED)}>
                      {purposeLabel(item.purpose)} · {item.reason.toLowerCase().replaceAll("_", " ")} · {formatDateTime(item.createdAt)}
                    </p>
                  </div>
                  <StatusDot state={item.success ? "ok" : "bad"} label={item.success ? "Succeeded" : "Failed"} />
                </li>
              ))}
            </ul>
          </section>
        </>
      )}

      <section className={CARD}>
        <h3 className="flex items-center gap-1.5 text-sm font-semibold">
          <Activity size={15} aria-hidden="true" />
          Provider and model status
        </h3>
        {config.providers.length === 0 ? <p className={cn("mt-2 text-sm", MUTED)}>No providers registered.</p> : null}
        <ul className="mt-3 space-y-3">
          {config.providers.map((provider) => {
            const models = config.models.filter((m) => m.providerId === provider.id);
            const available = models.filter((m) => m.availability === "available").length;
            return (
              <li key={provider.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <span className="flex items-center gap-1.5 font-medium">
                  <Cpu size={14} className={MUTED} aria-hidden="true" />
                  {provider.name}
                </span>
                <span className="flex items-center gap-4">
                  <span className={cn("text-xs", MUTED)}>
                    {available} of {models.length} models available
                  </span>
                  <StatusDot
                    state={!provider.enabled ? "idle" : provider.status === "connected" ? "ok" : provider.status === "error" ? "bad" : "idle"}
                    label={!provider.enabled ? "Disabled" : provider.status === "connected" ? "Connected" : provider.status === "error" ? "Failed" : "Not tested"}
                  />
                </span>
              </li>
            );
          })}
        </ul>
      </section>

      <ConfirmDialog
        open={confirm}
        title="Clear AI usage history?"
        description="Request counts and fallback history will be removed."
        confirmLabel="Clear"
        danger
        onCancel={() => setConfirm(false)}
        onConfirm={async () => {
          setConfirm(false);
          await state.run(() => aiConfigService.clearUsage(), "Usage history cleared");
          await load();
        }}
      />
    </div>
  );
}
