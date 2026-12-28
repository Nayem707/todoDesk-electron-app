import { cn } from "../../../utils/cn";
import type { ProjectStatus, TaskListStatus } from "../types/todo";

export interface StatusDetails {
  label: string;
  className: string;
  dotClassName: string;
}

export const TASK_LIST_STATUS: Record<TaskListStatus, StatusDetails> = {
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

export const PROJECT_STATUS: Record<ProjectStatus, StatusDetails> = {
  empty: { ...TASK_LIST_STATUS.not_started, label: "No Lists" },
  not_started: TASK_LIST_STATUS.not_started,
  active: { ...TASK_LIST_STATUS.running, label: "Active" },
  in_progress: {
    label: "In Progress",
    className:
      "border-violet-200 bg-violet-50 text-violet-800 dark:border-violet-900 dark:bg-violet-950/50 dark:text-violet-200",
    dotClassName: "bg-violet-500",
  },
  on_hold: TASK_LIST_STATUS.on_hold,
  completed: TASK_LIST_STATUS.completed,
};

export function StatusBadge({ status, compact = false }: { status: StatusDetails; compact?: boolean }) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1.5 rounded-full border font-medium",
        compact ? "px-2 py-0.5 text-[11px]" : "px-3 py-1.5 text-xs",
        status.className
      )}
    >
      <span className={cn("h-2 w-2 rounded-full", status.dotClassName)} />
      {status.label}
    </span>
  );
}
