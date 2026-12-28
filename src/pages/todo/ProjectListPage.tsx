import { useMemo, useRef, type RefObject } from "react";
import {
  Activity,
  AlarmClock,
  CheckCircle2,
  Circle,
  CirclePause,
  FolderKanban,
  ListTodo,
  Loader,
  Plus,
  type LucideIcon,
} from "lucide-react";
import { EmptyState } from "../../components/ui/EmptyState";
import { FilterDropdown } from "../../components/ui/FilterDropdown";
import { SearchBar } from "../../components/ui/SearchBar";
import { ProjectCard } from "./components/ProjectCard";
import {
  ProjectDetailsDrawer,
  type ProjectDetailsDrawerHandle,
} from "./components/ProjectDetailsDrawer";
import { StatCard } from "./components/ProjectStats";
import type { Project } from "./types/todo";
import {
  DEFAULT_PROJECT_QUERY,
  matchesProjectFilter,
  PROJECT_FILTERS,
  PROJECT_SORTS,
  queryProjects,
  type ProjectFilter,
  type ProjectQuery,
  type ProjectSort,
} from "./utils/projectFilters";

const FILTER_ICONS: Record<ProjectFilter, LucideIcon> = {
  all: FolderKanban,
  active: Activity,
  in_progress: Loader,
  not_started: Circle,
  on_hold: CirclePause,
  completed: CheckCircle2,
  overdue: AlarmClock,
};

const selectClass =
  "rounded-lg border border-[rgb(var(--border))] bg-[rgb(var(--surface))] px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-[rgb(var(--accent))]";

interface ProjectListPageProps {
  projects: Project[];
  loading: boolean;
  query: ProjectQuery;
  onQueryChange: (query: ProjectQuery) => void;
  searchRef: RefObject<HTMLInputElement | null>;
  onCreate: () => void;
  onOpen: (project: Project) => void;
  onEdit: (project: Project) => void;
  onDelete: (project: Project) => void;
}

export function ProjectListPage({
  projects,
  loading,
  query,
  onQueryChange,
  searchRef,
  onCreate,
  onOpen,
  onEdit,
  onDelete,
}: ProjectListPageProps) {
  const drawerRef = useRef<ProjectDetailsDrawerHandle>(null);
  const visible = useMemo(() => queryProjects(projects, query), [projects, query]);
  const counts = useMemo(
    () =>
      Object.fromEntries(
        PROJECT_FILTERS.map(({ id }) => [
          id,
          projects.filter((project) => matchesProjectFilter(project, id)).length,
        ])
      ) as Record<ProjectFilter, number>,
    [projects]
  );
  const totalTasks = projects.reduce((sum, project) => sum + project.taskCount, 0);
  const doneTasks = projects.reduce((sum, project) => sum + project.completedCount, 0);
  const update = (patch: Partial<ProjectQuery>) => onQueryChange({ ...query, ...patch });

  return (
    <div className="mx-auto max-w-4xl space-y-5 p-6">
      <div className="flex items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Projects</h1>
          <p className="mt-1 text-sm text-[rgb(var(--muted))]">
            Organize tasks into projects and lists.
          </p>
        </div>
        <button
          type="button"
          onClick={onCreate}
          className="inline-flex items-center gap-2 rounded-lg bg-[rgb(var(--accent))] px-3 py-2 text-sm font-medium text-[rgb(var(--accent-foreground))]"
        >
          <Plus size={16} />
          Create Project
        </button>
      </div>

      {loading ? (
        <div className="grid gap-3 sm:grid-cols-2">
          {Array.from({ length: 4 }).map((_, index) => (
            <div
              key={index}
              className="h-36 animate-pulse rounded-2xl bg-black/10 dark:bg-white/10"
            />
          ))}
        </div>
      ) : projects.length === 0 ? (
        <EmptyState
          title="No projects yet"
          description="Create a project to start organizing task lists and tasks."
          action={
            <button
              type="button"
              onClick={onCreate}
              className="rounded-lg bg-[rgb(var(--accent))] px-3 py-2 text-sm font-medium text-[rgb(var(--accent-foreground))]"
            >
              Create Project
            </button>
          }
        />
      ) : (
        <>
          <section aria-label="Projects overview" className="grid grid-cols-2 gap-2 sm:grid-cols-5">
            <StatCard icon={FolderKanban} label="Projects" value={projects.length} />
            <StatCard icon={Activity} label="Active" value={counts.active} />
            <StatCard icon={CheckCircle2} label="Completed" value={counts.completed} />
            <StatCard icon={AlarmClock} label="Overdue" value={counts.overdue} />
            <StatCard
              icon={ListTodo}
              label="Total tasks"
              value={totalTasks}
              hint={`${doneTasks} completed`}
            />
          </section>

          <div className="flex flex-wrap items-center gap-2">
            <SearchBar
              value={query.search}
              onChange={(search) => update({ search })}
              inputRef={searchRef}
              placeholder="Search projects or lists"
              ariaLabel="Search projects"
            />
            <FilterDropdown
              items={PROJECT_FILTERS.map((item) => ({
                ...item,
                icon: FILTER_ICONS[item.id],
                count: counts[item.id],
              }))}
              value={query.filter}
              onChange={(filter) => update({ filter })}
              ariaLabel="Filter projects"
            />
            <select
              value={query.sort}
              onChange={(event) => update({ sort: event.target.value as ProjectSort })}
              className={selectClass}
              aria-label="Sort projects"
            >
              {PROJECT_SORTS.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </select>
          </div>

          {visible.length === 0 ? (
            <EmptyState
              title="No matching projects"
              description="Try a different search or filter."
              action={
                <button
                  type="button"
                  onClick={() => onQueryChange({ ...DEFAULT_PROJECT_QUERY, sort: query.sort })}
                  className="rounded-lg bg-[rgb(var(--accent))] px-3 py-2 text-sm font-medium text-[rgb(var(--accent-foreground))]"
                >
                  Clear filters
                </button>
              }
            />
          ) : (
            <ul className="grid gap-3 sm:grid-cols-2">
              {visible.map((project) => (
                <li key={project.id}>
                  <ProjectCard
                    project={project}
                    onOpen={onOpen}
                    onView={(selected) => drawerRef.current?.open(selected.id)}
                    onEdit={onEdit}
                    onDelete={onDelete}
                  />
                </li>
              ))}
            </ul>
          )}
        </>
      )}

      <ProjectDetailsDrawer ref={drawerRef} projects={projects} />
    </div>
  );
}
