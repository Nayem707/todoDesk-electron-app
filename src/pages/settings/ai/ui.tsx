import { useId, type FormEvent, type ReactNode } from "react";
import { Loader2 } from "lucide-react";
import { Modal } from "../../../components/ui/Modal";
import { cn } from "../../../utils/cn";
import type { AiConfigState } from "./useAiConfig";
import type { AiConfigSnapshot, AiModel, Purpose } from "./types";

export const CARD = "rounded-2xl border border-[rgb(var(--border))] bg-[rgb(var(--surface))] p-5";
export const INPUT =
  "w-full rounded-lg border border-[rgb(var(--border))] bg-[rgb(var(--bg))] px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-[rgb(var(--accent))] disabled:opacity-60";
export const PRIMARY =
  "inline-flex items-center justify-center gap-2 rounded-lg bg-[rgb(var(--accent))] px-3 py-2 text-sm font-medium text-[rgb(var(--accent-foreground))] transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50";
export const SECONDARY =
  "inline-flex items-center justify-center gap-1.5 rounded-lg border border-[rgb(var(--border))] px-3 py-1.5 text-sm transition hover:bg-black/5 disabled:cursor-not-allowed disabled:opacity-50 dark:hover:bg-white/10";
export const ICON_BUTTON =
  "rounded-md p-1.5 text-[rgb(var(--muted))] hover:bg-black/5 hover:text-[rgb(var(--text))] disabled:opacity-40 dark:hover:bg-white/10";
export const MUTED = "text-[rgb(var(--muted))]";

export const CAPABILITY_LABELS = { text: "Text", vision: "Vision", coding: "Coding", reasoning: "Reasoning", image: "Image generation" };

export function supports(purpose: Purpose, model: AiModel) {
  return (
    purpose.requires.every((cap) => model.capabilities.includes(cap)) &&
    (purpose.anyOf.length === 0 || purpose.anyOf.some((cap) => model.capabilities.includes(cap)))
  );
}

export function isUsable(config: AiConfigSnapshot, model: AiModel) {
  const provider = config.providers.find((p) => p.id === model.providerId);
  return model.enabled && model.availability === "available" && Boolean(provider?.enabled) && provider?.status === "connected";
}

export function modelLabel(config: AiConfigSnapshot, model: AiModel) {
  const provider = config.providers.find((p) => p.id === model.providerId);
  return `${provider?.name ?? "Unknown"} / ${model.displayName}`;
}

export function StatusDot({ state, label }: { state: "ok" | "bad" | "idle"; label: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 text-xs", MUTED)}>
      <span
        aria-hidden
        className={cn(
          "h-2 w-2 rounded-full",
          state === "ok" ? "bg-emerald-500" : state === "bad" ? "bg-rose-500" : "bg-[rgb(var(--muted))]/50"
        )}
      />
      {label}
    </span>
  );
}

export function Toggle({
  checked,
  onChange,
  label,
  disabled,
}: {
  checked: boolean;
  onChange: (value: boolean) => void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        "relative h-5 w-9 shrink-0 rounded-full transition-colors disabled:opacity-40",
        checked ? "bg-[rgb(var(--accent))]" : "bg-black/15 dark:bg-white/20"
      )}
    >
      <span
        className={cn(
          "absolute left-0.5 top-0.5 h-4 w-4 rounded-full bg-white shadow transition-transform",
          checked && "translate-x-4"
        )}
      />
    </button>
  );
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="text-sm font-medium">{label}</span>
      <span className="mt-1 block">{children}</span>
      {hint ? <span className={cn("mt-1 block text-xs", MUTED)}>{hint}</span> : null}
    </label>
  );
}

export function FormModal({
  title,
  submitLabel,
  busy,
  error,
  disabled,
  onSubmit,
  onClose,
  children,
}: {
  title: string;
  submitLabel: string;
  busy: boolean;
  error?: string;
  disabled?: boolean;
  onSubmit: () => void;
  onClose: () => void;
  children: ReactNode;
}) {
  const id = useId();
  const submit = (event: FormEvent) => {
    event.preventDefault();
    onSubmit();
  };
  return (
    <Modal open labelledBy={id} className="flex max-h-full max-w-lg flex-col" onBackdropClick={onClose}>
      <form
        onSubmit={submit}
        onKeyDown={(event) => event.key === "Escape" && onClose()}
        className="flex min-h-0 flex-col"
      >
        <h2 id={id} className="text-lg font-semibold">
          {title}
        </h2>
        <div className="todo-scroll -mx-1 mt-4 min-h-0 flex-1 space-y-4 px-1 py-0.5">{children}</div>
        {error ? (
          <p role="alert" className="mt-3 text-sm text-[rgb(var(--danger))]">
            {error}
          </p>
        ) : null}
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" className={SECONDARY} onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className={PRIMARY} disabled={busy || disabled}>
            {busy ? <Loader2 size={14} className="animate-spin" /> : null}
            {submitLabel}
          </button>
        </div>
      </form>
    </Modal>
  );
}

export function ConfigGate({
  state,
  children,
}: {
  state: AiConfigState;
  children: (config: AiConfigSnapshot) => ReactNode;
}) {
  if (state.config) {
    return <>{children(state.config)}</>;
  }
  if (state.error) {
    return (
      <div role="alert" className={cn(CARD, "flex items-center justify-between gap-3 text-sm")}>
        <span className="text-[rgb(var(--danger))]">{state.error}</span>
        <button type="button" className={SECONDARY} onClick={() => void state.reload()}>
          Retry
        </button>
      </div>
    );
  }
  return <div className="h-64 animate-pulse rounded-2xl bg-black/10 dark:bg-white/10" />;
}
