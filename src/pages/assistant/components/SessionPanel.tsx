import { memo, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useIsPresent, useReducedMotion, type Transition } from "motion/react";
import {
  Activity,
  AlertTriangle,
  ArrowDownToLine,
  ArrowRight,
  ArrowRightLeft,
  ArrowUpFromLine,
  ChevronDown,
  Clock,
  Gauge,
  Image,
  Plus,
  RotateCcw,
  Send,
  Sparkles,
  X,
  type LucideIcon,
} from "lucide-react";

const ACTIVITY: Record<AiActivityType, { label: string; icon: LucideIcon; tone: string }> = {
  chat_created: { label: "Chat started", icon: Plus, tone: "text-green-600 dark:text-green-400" },
  message_sent: { label: "Message sent", icon: Send, tone: "text-blue-600 dark:text-blue-400" },
  image_sent: { label: "Image sent", icon: Image, tone: "text-blue-600 dark:text-blue-400" },
  reply_received: { label: "Reply received", icon: Sparkles, tone: "text-[rgb(var(--accent))]" },
  request_failed: { label: "Request failed", icon: AlertTriangle, tone: "text-rose-600 dark:text-rose-400" },
  retry: { label: "Retry", icon: RotateCcw, tone: "text-amber-600 dark:text-amber-400" },
  model_changed: { label: "Model switched", icon: ArrowRightLeft, tone: "text-blue-600 dark:text-blue-400" },
  mode_changed: { label: "Mode switched", icon: ArrowRightLeft, tone: "text-amber-600 dark:text-amber-400" },
};

const MODE_LABEL: Record<string, string> = {
  assistant: "General Assistant",
  coding: "Coding & Reasoning",
  summarization: "Summarization",
  translation: "Translation",
  image: "Image Generation",
  writing: "Writing",
  planning: "Planning",
  brainstorming: "Brainstorming",
  learning: "Learning",
};

function activityValue(activity: AiSessionActivity, value: string | null) {
  if (!value) {
    return "";
  }
  return activity.activityType === "mode_changed" ? (MODE_LABEL[value] ?? value) : value;
}

function replyUsageLabel(activity: AiSessionActivity) {
  const parts = [];
  if (activity.inputTokens != null) {
    parts.push(`${activity.inputTokens.toLocaleString()} in`);
  }
  if (activity.outputTokens != null) {
    parts.push(`${activity.outputTokens.toLocaleString()} out`);
  }
  if (activity.tokenCount != null) {
    parts.push(`${activity.tokenCount.toLocaleString()} total`);
  }
  return parts.length ? ` (${parts.join(" · ")})` : "";
}

function ActivityItem({ activity }: { activity: AiSessionActivity }) {
  const { label, icon: Icon, tone } = ACTIVITY[activity.activityType];
  const switched = activity.activityType === "model_changed" || activity.activityType === "mode_changed";
  return (
    <li className="relative pb-5 pl-9 last:pb-0">
      <span className="absolute left-0 top-0 flex h-6 w-6 items-center justify-center rounded-full border border-[rgb(var(--border))] bg-[rgb(var(--surface))]">
        <Icon size={12} className={tone} />
      </span>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <p className="min-w-0 break-words text-sm font-medium">{label}</p>
        <time dateTime={activity.createdAt} className="text-[11px] text-[rgb(var(--muted))]">
          {formatDateTime(activity.createdAt)}
        </time>
      </div>
      {switched ? (
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs text-[rgb(var(--muted))]">
          <span>{activityValue(activity, activity.oldValue) || "None"}</span>
          <ArrowRight size={12} aria-label="to" />
          <span className="text-[rgb(var(--text))]">{activityValue(activity, activity.newValue)}</span>
        </div>
      ) : (
        <p className="mt-1 break-words text-xs text-[rgb(var(--muted))]">
          {activity.description}
          {activity.activityType === "reply_received" ? replyUsageLabel(activity) : ""}
        </p>
      )}
    </li>
  );
}
import { EmptyState } from "../../../components/ui/EmptyState";
import { formatDateTime } from "../../../utils/dates";
import type { AiActivityType, AiSessionActivity, AiSessionStats } from "../types/ai";

const SPRING: Transition = { type: "spring", visualDuration: 0.32, bounce: 0 };
const FADE: Transition = { duration: 0.2, ease: "easeOut" };
const INSTANT: Transition = { duration: 0 };
const FOCUSABLE = 'button:not([disabled]), [href], input, select, textarea, [tabindex]:not([tabindex="-1"])';

const duration = (ms: number | null) => {
  if (ms === null) {
    return "—";
  }
  return ms < 1000 ? `${ms} ms` : `${(ms / 1000).toFixed(1)} s`;
};

const tokens = (value: number | null) => (value === null ? "—" : value.toLocaleString());
const totalTokens = (input: number | null, output: number | null) =>
  input === null && output === null ? "—" : ((input ?? 0) + (output ?? 0)).toLocaleString();

function Stat({ icon: Icon, label, value, hint }: { icon: LucideIcon; label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-xl bg-black/[0.03] px-3 py-2 dark:bg-white/[0.04]">
      <p className="flex items-center gap-1.5 text-[11px] text-[rgb(var(--muted))]">
        <Icon size={13} className="shrink-0" aria-hidden="true" />
        {label}
      </p>
      <p className="mt-0.5 text-sm font-medium tabular-nums">{value}</p>
      {hint ? <p className="mt-0.5 text-[11px] text-[rgb(var(--muted))]">{hint}</p> : null}
    </div>
  );
}

function ModelUsage({ model }: { model: AiSessionStats["models"][number] }) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  return (
    <div className="rounded-xl border border-[rgb(var(--border))]">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        title={open ? "Hide usage" : "Show usage"}
        onClick={() => setOpen((value) => !value)}
        className="flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left text-sm font-medium hover:bg-black/[0.03] dark:hover:bg-white/[0.04]"
      >
        <span className="min-w-0 truncate">{model.modelName}</span>
        <ChevronDown
          size={16}
          aria-hidden="true"
          className={`shrink-0 text-[rgb(var(--muted))] transition-transform motion-reduce:transition-none ${open ? "rotate-180" : ""}`}
        />
      </button>
      <div id={panelId} hidden={!open}>
        <div className="grid grid-cols-2 gap-2 px-3 pb-3 pt-1">
          <Stat icon={ArrowDownToLine} label="Tokens in" value={tokens(model.inputTokens)} />
          <Stat icon={ArrowUpFromLine} label="Tokens out" value={tokens(model.outputTokens)} />
          <Stat icon={Sparkles} label="Total tokens" value={totalTokens(model.inputTokens, model.outputTokens)} />
          <Stat
            icon={Send}
            label="Requests"
            value={model.requests.toLocaleString()}
            hint={`${model.succeeded} done · ${model.failed} failed`}
          />
        </div>
      </div>
    </div>
  );
}

const VISIBLE_ACTIVITIES = 5;

/** Sized to the latest few entries; older ones scroll. */
function ActivityList({ activities }: { activities: AiSessionActivity[] }) {
  const listRef = useRef<HTMLOListElement>(null);
  const [maxHeight, setMaxHeight] = useState<number>();

  useLayoutEffect(() => {
    const list = listRef.current!;
    const measure = () => {
      const next = list.children[VISIBLE_ACTIVITIES] as HTMLElement | undefined;
      setMaxHeight(next?.offsetTop);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(list);
    return () => observer.disconnect();
  }, [activities]);

  return (
    <div
      tabIndex={0}
      role="region"
      aria-label="Activity list"
      style={{ maxHeight }}
      className="todo-scroll min-h-40 overscroll-contain pr-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[rgb(var(--accent))]"
    >
      <ol
        ref={listRef}
        className="relative before:absolute before:bottom-2 before:left-3 before:top-2 before:w-px before:bg-[rgb(var(--border))]"
      >
        {activities.map((activity) => (
          <ActivityItem key={activity.id} activity={activity} />
        ))}
      </ol>
    </div>
  );
}

function SessionBody({
  stats,
  loading,
  error,
  sending,
}: {
  stats: AiSessionStats | null;
  loading: boolean;
  error: string;
  sending: boolean;
}) {
  return (
    <div className="space-y-5">
      {sending ? <p className="text-sm text-[rgb(var(--muted))]">Updating after this reply…</p> : null}
      {!stats && loading ? <p className="text-sm text-[rgb(var(--muted))]">Loading session…</p> : null}
      {!stats && !loading && !error ? (
        <p className="text-sm text-[rgb(var(--muted))]">Open or start a chat to see this session’s token and context usage.</p>
      ) : null}
      {error ? <p className="text-sm text-[rgb(var(--danger))]">{error}</p> : null}

      {stats ? (
        <>
          <section>
            <h3 className="mb-2 flex items-center gap-1.5 text-xs font-medium text-[rgb(var(--muted))]">
              <Activity size={13} aria-hidden="true" />
              Summary
            </h3>
            <div className="grid grid-cols-3 gap-2">
              <Stat icon={Send} label="Total requests" value={stats.totals.requests.toLocaleString()} hint={`${stats.totals.succeeded} done · ${stats.totals.failed} failed`} />
              <Stat
                icon={ArrowDownToLine}
                label="Tokens in"
                value={tokens(stats.totals.inputTokens)}
                hint={stats.totals.tokenRequests ? `From ${stats.totals.tokenRequests} replies` : "Appears after a reply"}
              />
              <Stat icon={ArrowUpFromLine} label="Tokens out" value={tokens(stats.totals.outputTokens)} />
              <Stat icon={Sparkles} label="Total tokens" value={totalTokens(stats.totals.inputTokens, stats.totals.outputTokens)} />
              <Stat icon={Clock} label="Average reply" value={duration(stats.totals.averageMs)} />
              <Stat
                icon={Gauge}
                label="Last reply"
                value={stats.lastRequest ? duration(stats.lastRequest.durationMs) : "—"}
                hint={stats.lastRequest?.success ? `${tokens(stats.lastRequest.outputTokens)} tokens out` : stats.lastRequest ? "Last request failed" : undefined}
              />
            </div>
          </section>

          <section>
            <h3 className="mb-2 flex items-center gap-1.5 text-xs font-medium text-[rgb(var(--muted))]">
              <Sparkles size={13} aria-hidden="true" />
              Models used
            </h3>
            {(stats.models ?? []).length === 0 ? (
              <p className="text-sm text-[rgb(var(--muted))]">Model usage appears after the first reply.</p>
            ) : (
              <div className="space-y-2">
                {(stats.models ?? []).map((model) => (
                  <ModelUsage key={model.modelName} model={model} />
                ))}
              </div>
            )}
          </section>

          <section aria-label="Activity timeline">
            <h3 className="mb-3 text-sm font-semibold">Activity</h3>
            {stats.activities.length === 0 ? (
              <EmptyState title="No activity yet" description="Model switches, messages, and replies in this chat will appear here." />
            ) : (
              <ActivityList activities={stats.activities} />
            )}
          </section>
        </>
      ) : null}
    </div>
  );
}

function SessionDrawer({
  stats,
  loading,
  error,
  sending,
  onClose,
}: {
  stats: AiSessionStats | null;
  loading: boolean;
  error: string;
  sending: boolean;
  onClose: () => void;
}) {
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const isPresent = useIsPresent();
  const reduceMotion = useReducedMotion();
  const hidden = reduceMotion ? { opacity: 0 } : { x: "100%" };
  const shown = reduceMotion ? { opacity: 1 } : { x: 0 };

  useEffect(() => {
    closeRef.current?.focus({ preventScroll: true });
  }, []);

  useEffect(() => {
    if (!isPresent) {
      return;
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        onClose();
        return;
      }
      if (event.key !== "Tab" || !panelRef.current) {
        return;
      }
      const items = Array.from(panelRef.current.querySelectorAll<HTMLElement>(FOCUSABLE));
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;
      if (!panelRef.current.contains(active)) {
        event.preventDefault();
        first?.focus();
      } else if (event.shiftKey && active === first) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && active === last) {
        event.preventDefault();
        first?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [isPresent, onClose]);

  return (
    <div className={`titlebar-no-drag fixed inset-0 z-50 overflow-hidden text-[rgb(var(--text))] ${isPresent ? "" : "pointer-events-none"}`}>
      <motion.div
        aria-hidden="true"
        className="absolute inset-0 bg-black/80"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={reduceMotion ? INSTANT : FADE}
        onClick={onClose}
      />
      <motion.div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        initial={hidden}
        animate={shown}
        exit={hidden}
        transition={reduceMotion ? INSTANT : SPRING}
        className="absolute inset-y-0 right-0 flex h-full w-full flex-col overflow-hidden border-l border-[rgb(var(--border))] bg-[rgb(var(--surface))] shadow-2xl md:max-w-[600px]"
      >
        <header className="flex items-center gap-3 border-b border-[rgb(var(--border))] p-5">
          <div className="min-w-0 flex-1">
            <h2 id={titleId} className="flex items-center gap-2 text-lg font-semibold">
              <Sparkles size={18} className="text-[rgb(var(--accent))]" aria-hidden="true" />
              Session activity
            </h2>
            <p className="truncate text-xs text-[rgb(var(--muted))]">{stats?.model || "This chat"}</p>
          </div>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label="Close session activity"
            className="rounded-lg p-2 text-[rgb(var(--muted))] hover:bg-black/5 hover:text-[rgb(var(--text))] dark:hover:bg-white/10"
          >
            <X size={18} />
          </button>
        </header>
        <div
          tabIndex={0}
          role="region"
          aria-label="Session activity content"
          className="todo-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain p-5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[rgb(var(--accent))]"
        >
          <SessionBody stats={stats} loading={loading} error={error} sending={sending} />
        </div>
      </motion.div>
    </div>
  );
}

export const SessionPanel = memo(function SessionPanel({
  open,
  stats,
  loading,
  error,
  sending,
  onClose,
}: {
  open: boolean;
  stats: AiSessionStats | null;
  loading: boolean;
  error: string;
  sending: boolean;
  onClose: () => void;
}) {
  const triggerRef = useRef<HTMLElement | null>(null);
  const wasOpen = useRef(false);
  if (open && !wasOpen.current) {
    triggerRef.current = document.activeElement as HTMLElement | null;
  }
  wasOpen.current = open;

  useEffect(() => {
    if (!open) {
      return;
    }
    const root = document.getElementById("root");
    root?.setAttribute("inert", "");
    return () => {
      root?.removeAttribute("inert");
      triggerRef.current?.focus({ preventScroll: true });
    };
  }, [open]);

  return createPortal(
    <AnimatePresence>
      {open ? <SessionDrawer stats={stats} loading={loading} error={error} sending={sending} onClose={onClose} /> : null}
    </AnimatePresence>,
    document.body
  );
});
