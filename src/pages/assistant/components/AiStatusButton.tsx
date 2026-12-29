import { AlertTriangle, LoaderCircle, Sparkles, WifiOff } from "lucide-react";
import { cn } from "../../../utils/cn";
import type { AiNavState } from "../utils/assistantUi";

export function AiStatusButton({
  state,
  model,
  provider,
  detail,
  onRefresh,
}: {
  state: AiNavState;
  model: string;
  provider?: string;
  detail?: string;
  onRefresh: () => void;
}) {
  const modelLabel = model.trim() || "AI model";
  const label =
    state === "active" ? modelLabel : state === "missing" ? `${modelLabel} missing` : state === "checking" ? "Checking…" : "Offline";
  const title =
    detail?.trim() ||
    (state === "active"
      ? `${modelLabel} is ready${provider ? ` on ${provider}` : ""}`
      : state === "missing"
        ? `${modelLabel} is not available`
        : state === "checking"
          ? "Checking the AI model…"
          : "The AI model is unavailable");

  return (
    <button
      type="button"
      onClick={onRefresh}
      title={title}
      aria-label={label}
      className={cn(
        "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-2.5 text-[11px] font-medium transition-colors",
        state === "active" &&
          "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 hover:bg-emerald-500/15 dark:text-emerald-300",
        state === "missing" &&
          "border-amber-500/35 bg-amber-500/10 text-amber-800 hover:bg-amber-500/15 dark:text-amber-300",
        (state === "offline" || state === "checking") &&
          "border-[rgb(var(--border))] bg-black/5 text-[rgb(var(--muted))] hover:bg-black/10 dark:hover:bg-white/10",
      )}
    >
      {state === "active" ? (
        <Sparkles size={13} aria-hidden="true" />
      ) : state === "missing" ? (
        <AlertTriangle size={13} aria-hidden="true" />
      ) : state === "checking" ? (
        <LoaderCircle size={13} className="animate-spin" aria-hidden="true" />
      ) : (
        <WifiOff size={13} aria-hidden="true" />
      )}
      <span className="max-w-[10rem] truncate whitespace-nowrap">{label}</span>
    </button>
  );
}
