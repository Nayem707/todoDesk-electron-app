import { useCallback, useEffect, useId, useImperativeHandle, useRef, useState, type Ref } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useIsPresent, useReducedMotion, type Transition } from "motion/react";
import {
  ArrowRight,
  ArrowRightLeft,
  CalendarClock,
  CalendarDays,
  CheckCircle2,
  CircleDashed,
  ExternalLink,
  Link2,
  ListChecks,
  ListTodo,
  Pencil,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { EmptyState } from "../../../components/ui/EmptyState";
import { cn } from "../../../utils/cn";
import { formatDateTime, getProjectDeadlineInfo, type DeadlineTone } from "../../../utils/dates";
import { useProjectDetails } from "../hooks/useProjectDetails";
import type { Project, ProjectActivity, ProjectActivityType, TaskListStatus } from "../types/todo";
import { deriveProjectStatus, taskListProgress } from "../utils/projectStatus";
import { resourceHost, resourceLabel } from "../utils/resourceLinks";
import { ExpandableText } from "./ExpandableText";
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

function StatCard({
  icon: Icon,
  label,
  value,
  hint,
  hintClassName,
}: {
  icon: typeof Plus;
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

const SPRING: Transition = { type: "spring", visualDuration: 0.32, bounce: 0 };
const FADE: Transition = { duration: 0.2, ease: "easeOut" };
const INSTANT: Transition = { duration: 0 };
const FOCUSABLE = 'button:not([disabled]), [href], input, select, textarea, [tabindex]:not([tabindex="-1"])';

export interface ProjectDetailsDrawerHandle {
  open: (projectId: string) => void;
}

export function ProjectDetailsDrawer({
  projects,
  ref,
}: {
  projects: Project[];
  ref: Ref<ProjectDetailsDrawerHandle>;
}) {
  const [selection, setSelection] = useState<{ id: string; session: number } | null>(null);
  const sessionRef = useRef(0);
  const triggerRef = useRef<HTMLElement | null>(null);
  const project = selection ? projects.find((item) => item.id === selection.id) : undefined;
  const isOpen = Boolean(project);

  useImperativeHandle(
    ref,
    () => ({
      open: (id) => {
        triggerRef.current = document.activeElement as HTMLElement | null;
        sessionRef.current += 1;
        setSelection({ id, session: sessionRef.current });
      },
    }),
    []
  );
  const close = useCallback(() => setSelection(null), []);

  useEffect(() => {
    if (!isOpen) {
      return;
    }
    const root = document.getElementById("root");
    root?.setAttribute("inert", "");
    return () => {
      root?.removeAttribute("inert");
      triggerRef.current?.focus({ preventScroll: true });
    };
  }, [isOpen]);

  return createPortal(
    <AnimatePresence>
      {project && selection ? (
        <DrawerPanel key={selection.session} project={project} onClose={close} />
      ) : null}
    </AnimatePresence>,
    document.body
  );
}

function DrawerPanel({ project, onClose }: { project: Project; onClose: () => void }) {
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const isPresent = useIsPresent();
  const reduceMotion = useReducedMotion();
  const { lists, activities, loading, error } = useProjectDetails(project.id);
  const status = PROJECT_STATUS[deriveProjectStatus(project.lists)];
  const progress = percent(project.completedCount, project.taskCount);
  const deadline = getProjectDeadlineInfo(project.deadline);
  const liveListIds = new Set(lists.map((list) => list.id));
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
      if ((event.ctrlKey || event.metaKey) && ["n", "f"].includes(event.key.toLowerCase())) {
        event.preventDefault();
        event.stopPropagation();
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
    <div
      className={`titlebar-no-drag fixed inset-0 z-50 overflow-hidden text-[rgb(var(--text))] ${
        isPresent ? "" : "pointer-events-none"
      }`}
    >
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
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
            <h2 id={titleId} className="break-words text-lg font-semibold">
              {project.name}
            </h2>
            <StatusBadge status={status} />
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

        <div
          tabIndex={0}
          role="region"
          aria-label="Project details content"
          className="todo-scroll min-h-0 flex-1 space-y-6 overflow-y-auto overscroll-contain p-5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[rgb(var(--accent))]"
        >
          <section aria-label="Project overview" className="grid gap-4">
            <h3 className="-mb-1 text-sm font-semibold">Overview</h3>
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
            <div className="-mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
              <StatCard icon={ListChecks} label="Task lists" value={project.listCount} />
              <StatCard icon={ListTodo} label="Total tasks" value={project.taskCount} />
              <StatCard icon={CheckCircle2} label="Completed" value={project.completedCount} />
              <StatCard
                icon={CircleDashed}
                label="Remaining"
                value={project.taskCount - project.completedCount}
              />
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

          <section aria-label="Project description">
            <h3 className="mb-2 text-sm font-semibold">Description</h3>
            {project.description ? (
              <ExpandableText text={project.description} lines={3} className="mt-0" />
            ) : (
              <p className="text-sm text-[rgb(var(--muted))]">No description</p>
            )}
          </section>

          <section aria-label="Resource links">
            <h3 className="mb-3 text-sm font-semibold">
              Resource links ({project.resourceLinks.length})
            </h3>
            {project.resourceLinks.length === 0 ? (
              <p className="text-xs text-[rgb(var(--muted))]">
                No resource links. Edit the project to add Google Docs, Figma, or other links.
              </p>
            ) : (
              <ul className="grid gap-2 sm:grid-cols-2">
                {project.resourceLinks.map((link, index) => (
                  <li key={`${index}-${link.url}`} className="min-w-0">
                    <a
                      href={link.url}
                      title={link.url}
                      onClick={(event) => {
                        event.preventDefault();
                        window.open(link.url, "_blank", "noopener,noreferrer");
                      }}
                      className="flex items-center gap-2.5 rounded-xl border border-[rgb(var(--border))] px-3 py-2.5 transition hover:border-[rgb(var(--accent))]/50 hover:bg-black/[0.02] dark:hover:bg-white/[0.04]"
                    >
                      <Link2 size={16} className="shrink-0 text-[rgb(var(--accent))]" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium">{resourceLabel(link)}</span>
                        <span className="block truncate text-[11px] text-[rgb(var(--muted))]">
                          {resourceHost(link.url)}
                        </span>
                      </span>
                      <ExternalLink size={14} className="shrink-0 text-[rgb(var(--muted))]" />
                    </a>
                  </li>
                ))}
              </ul>
            )}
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
                        <ProgressBar value={taskListProgress(list)} />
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
      </motion.div>
    </div>
  );
}
