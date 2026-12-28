import type { ProjectStatus, TaskListStatus } from "../types/todo";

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
