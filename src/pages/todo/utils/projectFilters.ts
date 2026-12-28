import { getProjectDeadlineInfo } from "../../../utils/dates";
import type { Project, ProjectStatus } from "../types/todo";
import { deriveProjectStatus } from "./projectStatus";

export type ProjectFilter = "all" | "overdue" | Exclude<ProjectStatus, "empty">;
export type ProjectSort = "oldest" | "newest" | "updated" | "deadline" | "alphabetical" | "progress";

export interface ProjectQuery {
  search: string;
  filter: ProjectFilter;
  sort: ProjectSort;
}

export const DEFAULT_PROJECT_QUERY: ProjectQuery = { search: "", filter: "all", sort: "oldest" };

export const PROJECT_FILTERS: { id: ProjectFilter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "active", label: "Active" },
  { id: "in_progress", label: "In Progress" },
  { id: "not_started", label: "Not Started" },
  { id: "on_hold", label: "On Hold" },
  { id: "completed", label: "Completed" },
  { id: "overdue", label: "Overdue" },
];

export const PROJECT_SORTS: { id: ProjectSort; label: string }[] = [
  { id: "oldest", label: "Oldest" },
  { id: "newest", label: "Newest" },
  { id: "updated", label: "Recently updated" },
  { id: "deadline", label: "Deadline" },
  { id: "alphabetical", label: "Alphabetical" },
  { id: "progress", label: "Progress" },
];

export function matchesProjectFilter(project: Project, filter: ProjectFilter) {
  if (filter === "all") {
    return true;
  }
  const status = deriveProjectStatus(project.lists);
  if (filter === "overdue") {
    return status !== "completed" && getProjectDeadlineInfo(project.deadline).tone === "overdue";
  }
  return status === filter;
}

function matchesProjectSearch(project: Project, search: string) {
  const query = search.trim().toLowerCase();
  return (
    !query ||
    [project.name, project.description, ...project.lists.map((list) => list.name)].some((text) =>
      text.toLowerCase().includes(query)
    )
  );
}

const time = (value: string) => new Date(value).getTime();
const ratio = (project: Project) => (project.taskCount > 0 ? project.completedCount / project.taskCount : 0);

const COMPARE: Record<ProjectSort, (a: Project, b: Project) => number> = {
  oldest: (a, b) => time(a.createdAt) - time(b.createdAt),
  newest: (a, b) => time(b.createdAt) - time(a.createdAt),
  updated: (a, b) => time(b.updatedAt) - time(a.updatedAt),
  deadline: (a, b) => {
    if (!a.deadline || !b.deadline) {
      return Number(!a.deadline) - Number(!b.deadline);
    }
    return time(a.deadline) - time(b.deadline);
  },
  alphabetical: (a, b) => a.name.localeCompare(b.name),
  progress: (a, b) => ratio(b) - ratio(a),
};

export function queryProjects(projects: Project[], { search, filter, sort }: ProjectQuery) {
  return projects
    .filter((project) => matchesProjectFilter(project, filter) && matchesProjectSearch(project, search))
    .sort(COMPARE[sort]);
}
