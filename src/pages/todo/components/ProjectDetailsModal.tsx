import { useEffect, useId, useRef } from "react";
import { createPortal } from "react-dom";
import { ArrowRight, ArrowRightLeft, Pencil, Plus, Trash2, X } from "lucide-react";
import { EmptyState } from "../../../components/ui/EmptyState";
import { formatDateTime } from "../../../utils/dates";
import { useProjectDetails } from "../hooks/useProjectDetails";
import type { Project, ProjectActivity, ProjectActivityType, TaskListStatus } from "../types/todo";
import { deriveProjectStatus } from "../utils/projectStatus";
import { ProjectDeadlineBadge } from "./ProjectDeadlineBadge";
import { ProjectStartDateBadge } from "./ProjectStartDateBadge";
import { PROJECT_STATUS, StatusBadge, TASK_LIST_STATUS } from "./StatusBadge";

const ACTIVITY: Record<ProjectActivityType, { label: string; icon: typeof Plus; tone: string }> = {
  list_created: { label: "List created", icon: Plus, tone: "text-green-600 dark:text-green-400" },
  list_status_changed: {
    label: "Status changed",
    icon: ArrowRightLeft,
    tone: "text-blue-600 dark:text-blue-400",
  },
  list_updated: { label: "List updated", icon: Pencil, tone: "text-amber-600 dark:text-amber-400" },
  list_deleted: { label: "List deleted", icon: Trash2, tone: "text-rose-600 dark:text-rose-400" },
};

function percent(done: number, total: number) {
  return total > 0 ? Math.round((done / total) * 100) : 0;
}

function ProgressBar({ value }: { value: number }) {
  return (
    <div className="h-2 overflow-hidden rounded-full bg-black/[0.06] dark:bg-white/[0.08]">
      <div className="h-full rounded-full bg-[rgb(var(--accent))]" style={{ width: `${value}%` }} />
    </div>
  );
}

function ListStatus({ value }: { value: string | null }) {
  const details = TASK_LIST_STATUS[value as TaskListStatus];
  return details ? <StatusBadge status={details} compact /> : null;
}

function ActivityItem({ activity, deleted }: { activity: ProjectActivity; deleted: boolean }) {
  const { label, icon: Icon, tone } = ACTIVITY[activity.activityType];
  const statusChange = activity.activityType === "list_status_changed";
  const renamed = activity.activityType === "list_updated" && activity.oldValue && activity.newValue;

  return (
    <li className="relative pb-5 pl-9 last:pb-0">
      <span className="absolute left-0 top-0 flex h-6 w-6 items-center justify-center rounded-full border border-[rgb(var(--border))] bg-[rgb(var(--surface))]">
        <Icon size={12} className={tone} />
      </span>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <p className="min-w-0 break-words text-sm font-medium">
          {activity.taskListName}
          {deleted ? (
            <span className="ml-2 text-[11px] font-normal text-[rgb(var(--muted))]">(deleted)</span>
          ) : null}
        </p>
        <time dateTime={activity.createdAt} className="text-[11px] text-[rgb(var(--muted))]">
          {formatDateTime(activity.createdAt)}
        </time>
      </div>
      <p className="text-xs text-[rgb(var(--muted))]">{label}</p>
      {statusChange ? (
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
          <ListStatus value={activity.oldValue} />
          <ArrowRight size={12} className="text-[rgb(var(--muted))]" aria-label="to" />
          <ListStatus value={activity.newValue} />
        </div>
      ) : (
        <p className="mt-1 break-words text-xs text-[rgb(var(--muted))]">
          {activity.description}
          {renamed ? ` (${activity.oldValue} → ${activity.newValue})` : ""}
        </p>
      )}
    </li>
  );
}

export function ProjectDetailsModal({ project, onClose }: { project: Project; onClose: () => void }) {
  const titleId = useId();
  const closeRef = useRef<HTMLButtonElement>(null);
  const { lists, activities, loading, error } = useProjectDetails(project.id);
  const status = PROJECT_STATUS[deriveProjectStatus(project.lists)];
  const progress = percent(project.completedCount, project.taskCount);
  const liveListIds = new Set(lists.map((list) => list.id));

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    return () => previous?.focus();
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  return createPortal(
    <div
      className="fixed inset-x-0 bottom-0 top-10 z-50 flex justify-end overflow-hidden bg-black/80 text-[rgb(var(--text))]"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="flex h-full w-full max-w-lg flex-col overflow-hidden border-l border-[rgb(var(--border))] bg-[rgb(var(--surface))] shadow-xl motion-safe:animate-slide-in-right"
      >
        <header className="flex items-start gap-3 border-b border-[rgb(var(--border))] p-5">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 id={titleId} className="break-words text-lg font-semibold">
                {project.name}
              </h2>
              <StatusBadge status={status} />
            </div>
            <p className="mt-1 max-h-24 overflow-y-auto whitespace-pre-wrap break-words text-sm text-[rgb(var(--muted))]">
              {project.description || "No description"}
            </p>
          </div>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label="Close project details"
            className="rounded-lg p-2 text-[rgb(var(--muted))] hover:bg-black/5 hover:text-[rgb(var(--text))] dark:hover:bg-white/10"
          >
            <X size={18} />
          </button>
        </header>

        <div className="todo-scroll min-h-0 flex-1 space-y-6 overflow-y-auto p-5">
          <section aria-label="Project overview" className="grid gap-4">
            <div className="flex flex-wrap items-start gap-3">
              <div>
                <p className="mb-1.5 text-xs font-medium text-[rgb(var(--muted))]">Start date</p>
                <ProjectStartDateBadge startDate={project.startDate} />
              </div>
              <div>
                <p className="mb-1.5 text-xs font-medium text-[rgb(var(--muted))]">Deadline</p>
                <ProjectDeadlineBadge deadline={project.deadline} />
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
          </section>

          {loading ? (
            <div className="h-40 animate-pulse rounded-2xl bg-black/10 dark:bg-white/10" />
          ) : error ? (
            <p role="alert" className="text-sm text-[rgb(var(--danger))]">
              {error}
            </p>
          ) : (
            <div className="grid gap-6">
              <section aria-label="Task lists">
                <h3 className="mb-3 text-sm font-semibold">Task lists ({lists.length})</h3>
                {lists.length === 0 ? (
                  <EmptyState title="No task lists" description="This project has no task lists." />
                ) : (
                  <ul className="space-y-2">
                    {lists.map((list) => (
                      <li
                        key={list.id}
                        className="rounded-xl border border-[rgb(var(--border))] p-3"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <p className="min-w-0 truncate text-sm font-medium">{list.name}</p>
                          <ListStatus value={list.status} />
                        </div>
                        <p className="mb-1.5 mt-2 text-xs text-[rgb(var(--muted))]">
                          {list.completedCount}/{list.taskCount} tasks done
                        </p>
                        <ProgressBar value={percent(list.completedCount, list.taskCount)} />
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              <section aria-label="Activity timeline">
                <h3 className="mb-3 text-sm font-semibold">Activity</h3>
                {activities.length === 0 ? (
                  <EmptyState
                    title="No activity yet"
                    description="Task list changes in this project will appear here."
                  />
                ) : (
                  <ol className="relative before:absolute before:bottom-2 before:left-3 before:top-2 before:w-px before:bg-[rgb(var(--border))]">
                    {activities.map((activity) => (
                      <ActivityItem
                        key={activity.id}
                        activity={activity}
                        deleted={!activity.taskListId || !liveListIds.has(activity.taskListId)}
                      />
                    ))}
                  </ol>
                )}
              </section>
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
