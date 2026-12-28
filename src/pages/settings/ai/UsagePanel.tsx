import { useCallback, useEffect, useState } from "react";
import { Loader2, RefreshCw, Trash2 } from "lucide-react";
import { ConfirmDialog } from "../../../components/ui/ConfirmDialog";
import { cn } from "../../../utils/cn";
import { formatDateTime } from "../../../utils/dates";
import { getErrorMessage } from "../../../utils/errors";
import { aiConfigService } from "./aiConfigService";
import type { AiConfigSnapshot, AiUsage } from "./types";
import { CARD, MUTED, SECONDARY, StatusDot } from "./ui";
import type { AiConfigState } from "./useAiConfig";

const seconds = (ms: number | null) => (ms === null ? "—" : `${(ms / 1000).toFixed(1)}s`);
const tokens = (input: number | null, output: number | null) =>
  input === null && output === null ? "Unavailable" : ((input ?? 0) + (output ?? 0)).toLocaleString();
const cost = (usd: number | null) => (usd === null ? "Unavailable" : `$${usd < 0.01 ? usd.toFixed(4) : usd.toFixed(2)}`);

export function UsagePanel({ config, state }: { config: AiConfigSnapshot; state: AiConfigState }) {
  const [usage, setUsage] = useState<AiUsage | null>(null);
  const [error, setError] = useState("");
  const [checking, setChecking] = useState(false);
  const [confirm, setConfirm] = useState(false);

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

  return (
    <div className="space-y-4">
      <div className="flex justify-end gap-2">
        <button type="button" className={SECONDARY} disabled={!usage?.total} onClick={() => setConfirm(true)}>
          <Trash2 size={14} /> Clear history
        </button>
        <button type="button" className={SECONDARY} disabled={checking} onClick={() => void refresh()}>
          {checking ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />} Refresh status
        </button>
      </div>

      <section className={CARD}>
        <h3 className="text-sm font-semibold">Provider and model status</h3>
        {config.providers.length === 0 ? <p className={cn("mt-2 text-sm", MUTED)}>No providers registered.</p> : null}
        <ul className="mt-3 space-y-3">
          {config.providers.map((provider) => {
            const models = config.models.filter((m) => m.providerId === provider.id);
            const available = models.filter((m) => m.availability === "available").length;
            return (
              <li key={provider.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <span className="font-medium">{provider.name}</span>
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
          <div className="grid grid-cols-3 gap-3 lg:grid-cols-6">
            {[
              ["Requests", usage.total.toLocaleString()],
              ["Successful", usage.succeeded.toLocaleString()],
              ["Failed", usage.failed.toLocaleString()],
              ["Avg response", seconds(usage.averageMs)],
              ["Tokens", tokens(usage.inputTokens, usage.outputTokens), usage.tokenRequests ? `${usage.tokenRequests} requests reported` : ""],
              ["Est. cost", cost(usage.costUsd), usage.costRequests ? `${usage.costRequests} priced requests` : "No pricing data"],
            ].map(([label, value, hint]) => (
              <div key={label} className="rounded-xl border border-[rgb(var(--border))] bg-[rgb(var(--surface))] p-3">
                <p className={cn("text-xs", MUTED)}>{label}</p>
                <p className="mt-1 text-base font-semibold tabular-nums">{value}</p>
                {hint ? <p className={cn("text-[11px]", MUTED)}>{hint}</p> : null}
              </div>
            ))}
          </div>

          <section className={CARD}>
            <h3 className="text-sm font-semibold">By model</h3>
            <table className="mt-3 w-full text-left text-sm">
              <thead className={cn("text-xs", MUTED)}>
                <tr>
                  <th className="pb-2 font-medium">Model</th>
                  <th className="pb-2 font-medium">Requests</th>
                  <th className="pb-2 font-medium">Avg</th>
                  <th className="pb-2 font-medium">Tokens</th>
                  <th className="pb-2 font-medium">Cost</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[rgb(var(--border))]">
                {usage.byModel.map((row) => (
                  <tr key={`${row.providerName}/${row.modelName}`}>
                    <td className="py-2">{row.providerName} / {row.modelName}</td>
                    <td className="py-2 tabular-nums">{row.succeeded}/{row.total}</td>
                    <td className="py-2 tabular-nums">{seconds(row.averageMs)}</td>
                    <td className="py-2 tabular-nums">{tokens(row.inputTokens, row.outputTokens)}</td>
                    <td className="py-2 tabular-nums">{cost(row.costUsd)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          <section className={CARD}>
            <h3 className="text-sm font-semibold">Fallback history</h3>
            {usage.fallbacks.length === 0 ? <p className={cn("mt-2 text-sm", MUTED)}>No fallbacks have run.</p> : null}
            <ul className="mt-2 divide-y divide-[rgb(var(--border))]">
              {usage.fallbacks.map((item) => (
                <li key={item.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                  <div className="min-w-0">
                    <p className="truncate">{item.from} → {item.to}</p>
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
