import { CalendarClock, CalendarDays, CheckCircle2, CircleDashed, ListChecks, ListTodo } from "lucide-react";
import { cn } from "../../../utils/cn";
import { getProjectDeadlineInfo, type DeadlineTone } from "../../../utils/dates";
import type { Project } from "../types/todo";

const DEADLINE_TONE: Record<DeadlineTone, string> = {
  none: "text-[rgb(var(--muted))]",
  ok: "text-teal-700 dark:text-teal-300",
  soon: "text-amber-700 dark:text-amber-300",
  today: "text-orange-700 dark:text-orange-300",
  overdue: "text-rose-700 dark:text-rose-300",
};

function formatDate(value: string | null) {
  return value
    ? new Date(value).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })
    : "Not set";
}

export function ProgressBar({ value }: { value: number }) {
  return (
    <div className="h-2 overflow-hidden rounded-full bg-black/[0.06] dark:bg-white/[0.08]">
      <div className="h-full rounded-full bg-[rgb(var(--accent))]" style={{ width: `${value}%` }} />
    </div>
  );
}

export function StatCard({
  icon: Icon,
  label,
  value,
  hint,
  hintClassName,
}: {
  icon: typeof ListTodo;
  label: string;
  value: string | number;
  hint?: string;
  hintClassName?: string;
}) {
  return (
    <div className="min-w-0 rounded-xl border border-[rgb(var(--border))] bg-black/[0.02] p-3 dark:bg-white/[0.03]">
      <p className="flex items-center gap-1.5 text-xs font-medium text-[rgb(var(--muted))]">
        <Icon size={14} className="shrink-0" aria-hidden="true" />
        <span className="truncate">{label}</span>
      </p>
      <p className="mt-1.5 truncate text-base font-semibold tabular-nums">{value}</p>
      {hint ? (
        <p className={cn("mt-0.5 truncate text-[11px] text-[rgb(var(--muted))]", hintClassName)}>{hint}</p>
      ) : null}
    </div>
  );
}

export function ProjectStats({ project }: { project: Project }) {
  const deadline = getProjectDeadlineInfo(project.deadline);
  const progress =
    project.taskCount > 0 ? Math.round((project.completedCount / project.taskCount) * 100) : 0;

  return (
    <div className="grid gap-4">
      <div className="grid gap-2">
        <div className="grid grid-cols-2 gap-2">
          <StatCard icon={CalendarDays} label="Start date" value={formatDate(project.startDate)} />
          <StatCard
            icon={CalendarClock}
            label="Deadline"
            value={formatDate(project.deadline)}
            hint={project.deadline ? deadline.label : undefined}
            hintClassName={DEADLINE_TONE[deadline.tone]}
          />
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <StatCard icon={ListChecks} label="Task lists" value={project.listCount} />
          <StatCard icon={ListTodo} label="Total tasks" value={project.taskCount} />
          <StatCard icon={CheckCircle2} label="Completed" value={project.completedCount} />
          <StatCard
            icon={CircleDashed}
            label="Remaining"
            value={project.taskCount - project.completedCount}
          />
        </div>
      </div>
      <div>
        <p className="mb-1.5 text-xs font-medium text-[rgb(var(--muted))]">Overall progress</p>
        <div className="mb-1.5 flex justify-between text-xs text-[rgb(var(--muted))]">
          <span>
            {project.completedCount}/{project.taskCount} tasks done
          </span>
          <span className="tabular-nums">{progress}%</span>
        </div>
        <ProgressBar value={progress} />
      </div>
    </div>
  );
}
