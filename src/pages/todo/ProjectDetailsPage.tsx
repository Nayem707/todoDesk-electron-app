import { useMemo, useRef } from "react";
import { ArrowLeft, Eye, Pencil, Plus } from "lucide-react";
import { EmptyState } from "../../components/ui/EmptyState";
import { ExpandableText } from "./components/ExpandableText";
import {
  ProjectDetailsDrawer,
  type ProjectDetailsDrawerHandle,
} from "./components/ProjectDetailsDrawer";
import { ProjectStats } from "./components/ProjectStats";
import { TaskListCard } from "./components/TaskListCard";
import type { Project, TaskList, TaskListStatus } from "./types/todo";

const STATUS_RANK: Record<TaskListStatus, number> = {
  running: 0,
  not_started: 1,
  on_hold: 2,
  completed: 3,
};

interface ProjectDetailsPageProps {
  project: Project;
  lists: TaskList[];
  loading: boolean;
  onBack: () => void;
  onEditProject: () => void;
  onCreateList: () => void;
  onOpenList: (list: TaskList) => void;
  onRenameList: (list: TaskList) => void;
  onDeleteList: (list: TaskList) => void;
  onChangeListStatus: (list: TaskList, status: TaskListStatus) => Promise<boolean>;
}

export function ProjectDetailsPage({
  project,
  lists,
  loading,
  onBack,
  onEditProject,
  onCreateList,
  onOpenList,
  onRenameList,
  onDeleteList,
  onChangeListStatus,
}: ProjectDetailsPageProps) {
  const drawerRef = useRef<ProjectDetailsDrawerHandle>(null);
  const sortedLists = useMemo(
    () =>
      [...lists].sort(
        (a, b) => STATUS_RANK[a.status] - STATUS_RANK[b.status] || a.position - b.position
      ),
    [lists]
  );

  return (
    <div className="mx-auto max-w-4xl space-y-5 p-6">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="mb-3 inline-flex items-center gap-1.5 text-sm text-[rgb(var(--muted))] hover:text-[rgb(var(--text))]"
          >
            <ArrowLeft size={14} />
            Projects
          </button>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-semibold">{project.name}</h1>
            <button
              type="button"
              onClick={onEditProject}
              className="rounded-md p-1.5 text-[rgb(var(--muted))] hover:bg-black/5 hover:text-[rgb(var(--text))] dark:hover:bg-white/10"
              aria-label={`Edit ${project.name}`}
            >
              <Pencil size={14} />
            </button>
          </div>
          {project.description ? (
            <ExpandableText text={project.description} />
          ) : (
            <p className="mt-1 text-sm text-[rgb(var(--muted))]">No description</p>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={() => drawerRef.current?.open(project.id)}
            aria-haspopup="dialog"
            className="inline-flex items-center gap-2 rounded-lg border border-[rgb(var(--border))] bg-[rgb(var(--surface))] px-3 py-2 text-sm font-medium hover:bg-black/5 dark:hover:bg-white/10"
          >
            <Eye size={16} />
            Details
          </button>
          <button
            type="button"
            onClick={onCreateList}
            className="inline-flex items-center gap-2 rounded-lg border border-transparent bg-[rgb(var(--accent))] px-3 py-2 text-sm font-medium text-[rgb(var(--accent-foreground))]"
          >
            <Plus size={16} />
            New List
          </button>
        </div>
      </div>

      <section aria-label="Project overview">
        <ProjectStats project={project} />
      </section>

      {loading ? (
        <div className="grid gap-3 sm:grid-cols-2">
          {Array.from({ length: 4 }).map((_, index) => (
            <div
              key={index}
              className="h-72 animate-pulse rounded-2xl bg-black/10 dark:bg-white/10"
            />
          ))}
        </div>
      ) : sortedLists.length === 0 ? (
        <EmptyState
          title="No task lists"
          description="Create a list to start adding tasks in this project."
          action={
            <button
              type="button"
              onClick={onCreateList}
              className="rounded-lg bg-[rgb(var(--accent))] px-3 py-2 text-sm font-medium text-[rgb(var(--accent-foreground))]"
            >
              New List
            </button>
          }
        />
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {sortedLists.map((list) => (
            <li key={list.id}>
              <TaskListCard
                list={list}
                listCount={lists.length}
                onOpen={onOpenList}
                onRename={onRenameList}
                onDelete={onDeleteList}
                onChangeStatus={onChangeListStatus}
              />
            </li>
          ))}
        </ul>
      )}

      <ProjectDetailsDrawer ref={drawerRef} projects={[project]} />
    </div>
  );
}
