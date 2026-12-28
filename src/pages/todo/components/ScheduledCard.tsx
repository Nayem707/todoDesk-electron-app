import { useEffect, useRef, useState } from "react";
import {
  CalendarClock,
  CalendarDays,
  Check,
  ChevronDown,
  Eye,
  MoreVertical,
  Pencil,
  Trash2,
} from "lucide-react";
import {
  calendarDaysUntil,
  getProjectDeadlineInfo,
} from "../../../utils/dates";
import { cn } from "../../../utils/cn";
import { ExpandableText } from "./ExpandableText";
import type { TaskListStatus } from "../types/todo";

interface ScheduledCardProps {
  entityLabel: string;
  title: string;
  description: string;
  descriptionLabel?: string;
  /** When set, these titles replace the description, which moves behind an eye button. */
  items?: { id: string; name: string }[];
  progress: number;
  progressSummary: string;
  startDate: string | null;
  deadline: string | null;
  status?: TaskListStatus;
  onStatusChange?: (status: TaskListStatus) => Promise<boolean>;
  editActionLabel: string;
  deleteActionLabel?: string;
  deleteDisabled?: boolean;
  deleteDisabledTitle?: string;
  onOpen: () => void;
  onEdit: () => void;
  onDelete: () => void;
}

const countdownToneClass = {
  none: "border-[rgb(var(--border))] bg-black/[0.03] text-[rgb(var(--text))] dark:bg-white/[0.04]",
  ok: "border-teal-200/80 bg-teal-50 text-teal-800 dark:border-teal-900 dark:bg-teal-950/50 dark:text-teal-200",
  soon: "border-amber-200/80 bg-amber-50 text-amber-900 dark:border-amber-900 dark:bg-amber-950/50 dark:text-amber-200",
  today:
    "border-orange-300/80 bg-orange-50 text-orange-900 dark:border-orange-900 dark:bg-orange-950/50 dark:text-orange-200",
  overdue:
    "border-rose-300/80 bg-rose-50 text-rose-800 dark:border-rose-900 dark:bg-rose-950/50 dark:text-rose-200",
};

const statusDetails: Record<
  TaskListStatus,
  { label: string; className: string; dotClassName: string }
> = {
  not_started: {
    label: "Not Started",
    className:
      "border-[rgb(var(--border))] bg-black/[0.03] text-[rgb(var(--muted))] dark:bg-white/[0.04]",
    dotClassName: "bg-[rgb(var(--muted))]",
  },
  running: {
    label: "Running",
    className:
      "border-blue-200 bg-blue-50 text-blue-800 dark:border-blue-900 dark:bg-blue-950/50 dark:text-blue-200",
    dotClassName: "bg-blue-500",
  },
  on_hold: {
    label: "On Hold",
    className:
      "border-orange-200 bg-orange-50 text-orange-800 dark:border-orange-900 dark:bg-orange-950/50 dark:text-orange-200",
    dotClassName: "bg-orange-500",
  },
  completed: {
    label: "Completed",
    className:
      "border-green-200 bg-green-50 text-green-800 dark:border-green-900 dark:bg-green-950/50 dark:text-green-200",
    dotClassName: "bg-green-500",
  },
};

const taskListStatuses: TaskListStatus[] = [
  "not_started",
  "running",
  "on_hold",
  "completed",
];

function formatCardDate(value: string | null, emptyLabel: string) {
  if (!value) {
    return emptyLabel;
  }
  const date = new Date(value);
  return date.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: date.getFullYear() !== new Date().getFullYear() ? "numeric" : undefined,
  });
}

export function ScheduledCard({
  entityLabel,
  title,
  description,
  descriptionLabel,
  items,
  progress,
  progressSummary,
  startDate,
  deadline,
  status,
  onStatusChange,
  editActionLabel,
  deleteActionLabel = `Delete ${entityLabel.toLowerCase()}`,
  deleteDisabled = false,
  deleteDisabledTitle,
  onOpen,
  onEdit,
  onDelete,
}: ScheduledCardProps) {
  const [actionsOpen, setActionsOpen] = useState(false);
  const [descriptionOpen, setDescriptionOpen] = useState(false);
  const [statusMenuOpen, setStatusMenuOpen] = useState(false);
  const [statusSaving, setStatusSaving] = useState(false);
  const [selectedStatus, setSelectedStatus] = useState<TaskListStatus>(
    status ?? "not_started"
  );
  const actionsRef = useRef<HTMLDivElement>(null);
  const statusRef = useRef<HTMLDivElement>(null);
  const deadlineInfo = getProjectDeadlineInfo(deadline);
  const startDays = calendarDaysUntil(startDate);
  const startsInFuture = startDays !== null && startDays > 0;
  const countdown = {
    label: startsInFuture
      ? `Starts in ${startDays} ${startDays === 1 ? "day" : "days"}`
      : deadlineInfo.label,
    tone: startsInFuture
      ? startDays <= 7
        ? "soon"
        : "ok"
      : deadlineInfo.tone,
    helper: `Please update ${entityLabel.toLowerCase()} date`,
  };
  const currentStatus = statusDetails[selectedStatus];

  useEffect(() => {
    if (!actionsOpen && !descriptionOpen) {
      return;
    }

    const close = () => {
      setActionsOpen(false);
      setDescriptionOpen(false);
    };
    const closeOnOutsideClick = (event: PointerEvent) => {
      if (!actionsRef.current?.contains(event.target as Node)) {
        close();
      }
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        close();
      }
    };

    document.addEventListener("pointerdown", closeOnOutsideClick);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutsideClick);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [actionsOpen, descriptionOpen]);

  useEffect(() => {
    setSelectedStatus(status ?? "not_started");
  }, [status]);

  useEffect(() => {
    if (!statusMenuOpen) {
      return;
    }

    const closeOnOutsideClick = (event: PointerEvent) => {
      if (!statusRef.current?.contains(event.target as Node)) {
        setStatusMenuOpen(false);
      }
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setStatusMenuOpen(false);
      }
    };

    document.addEventListener("pointerdown", closeOnOutsideClick);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutsideClick);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [statusMenuOpen]);

  const changeStatus = async (nextStatus: TaskListStatus) => {
    if (!onStatusChange || nextStatus === selectedStatus || statusSaving) {
      setStatusMenuOpen(false);
      return;
    }

    const previousStatus = selectedStatus;
    setSelectedStatus(nextStatus);
    setStatusMenuOpen(false);
    setStatusSaving(true);
    try {
      const saved = await onStatusChange(nextStatus);
      if (!saved) {
        setSelectedStatus(previousStatus);
      }
    } finally {
      setStatusSaving(false);
    }
  };

  return (
    <article
      onClick={onOpen}
      className={cn(
        "flex h-full cursor-pointer flex-col rounded-2xl border bg-[rgb(var(--surface))] p-5 shadow-card transition hover:border-[rgb(var(--accent))]/40 dark:shadow-card-dark",
        deadlineInfo.tone === "overdue"
          ? "border-rose-300/70 dark:border-rose-900/80"
          : deadlineInfo.tone === "today"
            ? "border-orange-300/70 dark:border-orange-900/80"
            : "border-[rgb(var(--border))]"
      )}
    >
      <header className="flex items-start gap-3">
        <button
          type="button"
          onClick={(event) => {
            event.stopPropagation();
            onOpen();
          }}
          className="min-w-0 flex-1 truncate text-left text-base font-semibold hover:text-[rgb(var(--accent))]"
        >
          {title}
        </button>
        <div ref={actionsRef} className="relative -mr-2 -mt-2 flex shrink-0 items-center">
          {items ? (
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                setActionsOpen(false);
                setDescriptionOpen((open) => !open);
              }}
              aria-label={`View ${entityLabel.toLowerCase()} description for ${title}`}
              aria-expanded={descriptionOpen}
              title={`View ${entityLabel.toLowerCase()} description`}
              className="rounded-lg p-2 text-[rgb(var(--muted))] hover:bg-black/5 hover:text-[rgb(var(--text))] dark:hover:bg-white/10"
            >
              <Eye size={18} />
            </button>
          ) : null}
          {descriptionOpen ? (
            <div
              role="dialog"
              aria-label={`${entityLabel} description`}
              onClick={(event) => event.stopPropagation()}
              className="absolute right-0 top-full z-20 mt-1 w-64 cursor-default rounded-xl border border-[rgb(var(--border))] bg-[rgb(var(--surface))] p-3 shadow-xl"
            >
              <p className="text-xs font-medium text-[rgb(var(--muted))]">
                {descriptionLabel ?? `${entityLabel} Description:`}
              </p>
              <p className="mt-1 max-h-48 overflow-y-auto whitespace-pre-wrap break-words text-sm">
                {description || "No description"}
              </p>
            </div>
          ) : null}
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              setDescriptionOpen(false);
              setActionsOpen((open) => !open);
            }}
            aria-label={`${entityLabel} actions for ${title}`}
            aria-haspopup="menu"
            aria-expanded={actionsOpen}
            className="rounded-lg p-2 text-[rgb(var(--muted))] hover:bg-black/5 hover:text-[rgb(var(--text))] dark:hover:bg-white/10"
          >
            <MoreVertical size={18} />
          </button>
          {actionsOpen ? (
            <div
              role="menu"
              className="absolute right-0 top-full z-20 mt-1 min-w-36 rounded-xl border border-[rgb(var(--border))] bg-[rgb(var(--surface))] p-1 shadow-xl"
            >
              <button
                type="button"
                role="menuitem"
                onClick={(event) => {
                  event.stopPropagation();
                  setActionsOpen(false);
                  onEdit();
                }}
                className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm hover:bg-black/5 dark:hover:bg-white/10"
              >
                <Pencil size={14} />
                {editActionLabel}
              </button>
              <button
                type="button"
                role="menuitem"
                disabled={deleteDisabled}
                title={deleteDisabled ? deleteDisabledTitle : undefined}
                onClick={(event) => {
                  event.stopPropagation();
                  if (deleteDisabled) {
                    return;
                  }
                  setActionsOpen(false);
                  onDelete();
                }}
                className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-rose-600 hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-40 dark:hover:bg-rose-950"
              >
                <Trash2 size={14} />
                {deleteActionLabel}
              </button>
            </div>
          ) : null}
        </div>
      </header>

      {items ? (
        <ul
          aria-label={`${entityLabel} lists`}
          className="mt-2 max-h-32 space-y-1 overflow-y-auto text-sm text-[rgb(var(--muted))]"
        >
          {items.map((item) => (
            <li key={item.id} className="flex items-center gap-2">
              <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[rgb(var(--muted))]" />
              <span className="truncate">{item.name}</span>
            </li>
          ))}
        </ul>
      ) : description ? (
        <ExpandableText
          text={descriptionLabel ? `${descriptionLabel} ${description}` : description}
          className="mt-2"
        />
      ) : (
        <p className="mt-2 text-sm text-[rgb(var(--muted))]">No description</p>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-2">
        {status !== undefined && onStatusChange ? (
          <div ref={statusRef} className="relative shrink-0">
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                setStatusMenuOpen((open) => !open);
              }}
              disabled={statusSaving}
              aria-label={`Change task list status, currently ${currentStatus.label}`}
              aria-haspopup="menu"
              aria-expanded={statusMenuOpen}
              className={cn(
                "inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium transition disabled:cursor-wait disabled:opacity-70",
                currentStatus.className
              )}
            >
              <span className={cn("h-2 w-2 rounded-full", currentStatus.dotClassName)} />
              {currentStatus.label}
              <ChevronDown size={13} />
            </button>
            {statusMenuOpen ? (
              <div
                role="menu"
                className="absolute left-0 top-full z-20 mt-1 min-w-40 rounded-xl border border-[rgb(var(--border))] bg-[rgb(var(--surface))] p-1 shadow-xl"
              >
                {taskListStatuses.map((nextStatus) => {
                  const option = statusDetails[nextStatus];
                  return (
                    <button
                      key={nextStatus}
                      type="button"
                      role="menuitemradio"
                      aria-checked={selectedStatus === nextStatus}
                      onClick={(event) => {
                        event.stopPropagation();
                        void changeStatus(nextStatus);
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm hover:bg-black/5 dark:hover:bg-white/10"
                    >
                      <span
                        className={cn("h-2 w-2 rounded-full", option.dotClassName)}
                      />
                      <span className="flex-1">{option.label}</span>
                      {selectedStatus === nextStatus ? <Check size={14} /> : null}
                    </button>
                  );
                })}
              </div>
            ) : null}
          </div>
        ) : null}
        <span
          className={cn(
            "inline-flex items-center rounded-full border px-3 py-1.5 text-xs font-medium",
            countdownToneClass[countdown.tone]
          )}
          aria-label={`${entityLabel} countdown`}
          title={countdown.helper}
        >
          {countdown.label}
        </span>
      </div>

      <section className="mt-5" aria-label={`${entityLabel} progress`}>
        <div className="h-2.5 overflow-hidden rounded-full border border-[rgb(var(--border))] bg-black/[0.03] dark:bg-white/[0.04]">
          <div
            className="h-full rounded-full bg-[rgb(var(--accent))] transition-all"
            style={{ width: `${progress}%` }}
          />
        </div>
        <div className="mt-1.5 flex items-center justify-between gap-3 text-xs text-[rgb(var(--muted))]">
          <p className="min-w-0 truncate">{progressSummary}</p>
          <span className="shrink-0 tabular-nums">{progress}%</span>
        </div>
      </section>

      <section className="mt-5 grid grid-cols-2 gap-3" aria-label={`${entityLabel} dates`}>
        <div className="flex min-w-0 items-center gap-2 rounded-xl border border-[rgb(var(--border))] px-3 py-2.5">
          <CalendarDays
            size={17}
            className="shrink-0 text-[rgb(var(--muted))]"
            aria-hidden="true"
          />
          <div className="min-w-0">
            <p className="text-xs font-medium text-[rgb(var(--muted))]">Start Date</p>
            <p className="mt-0.5 truncate text-sm font-medium">
              {formatCardDate(startDate, "No start date")}
            </p>
          </div>
        </div>
        <div className="flex min-w-0 items-center gap-2 rounded-xl border border-[rgb(var(--border))] px-3 py-2.5">
          <CalendarClock
            size={17}
            className="shrink-0 text-[rgb(var(--muted))]"
            aria-hidden="true"
          />
          <div className="min-w-0">
            <p className="text-xs font-medium text-[rgb(var(--muted))]">End Date</p>
            <p className="mt-0.5 truncate text-sm font-medium">
              {formatCardDate(deadline, "No end date")}
            </p>
          </div>
        </div>
      </section>
    </article>
  );
}
