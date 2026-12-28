import type { Project, ProjectStatus, TaskList, TaskListStatus } from "../types/todo";

/** A list marked completed always shows full progress. */
export function taskListProgress(list: Pick<TaskList, "status" | "completedCount" | "taskCount">) {
  if (list.status === "completed") {
    return 100;
  }
  return list.taskCount > 0 ? Math.round((list.completedCount / list.taskCount) * 100) : 0;
}

/** Project status is always derived from its task lists and never stored. */
export function deriveProjectStatus(lists: { status: TaskListStatus }[]): ProjectStatus {
  if (lists.length === 0) {
    return "empty";
  }
  const has = (status: TaskListStatus) => lists.some((list) => list.status === status);
  const all = (status: TaskListStatus) => lists.every((list) => list.status === status);

  if (has("running")) {
    return "active";
  }
  if (all("completed")) {
    return "completed";
  }
  if (all("not_started")) {
    return "not_started";
  }
  if (has("on_hold")) {
    return "on_hold";
  }
  // Only a mix of completed and not_started lists remains.
  return "in_progress";
}

/** A project whose lists are all completed shows full progress. */
export function projectProgress(project: Pick<Project, "lists" | "completedCount" | "taskCount">) {
  if (deriveProjectStatus(project.lists) === "completed") {
    return 100;
  }
  return project.taskCount > 0 ? Math.round((project.completedCount / project.taskCount) * 100) : 0;
}
