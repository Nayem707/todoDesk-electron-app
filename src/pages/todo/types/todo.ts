export type Priority = "low" | "medium" | "high";

export type TodoScreen = "projects" | "project" | "list";

export type TodoListFilter =
  | "all"
  | "available"
  | "today"
  | "upcoming"
  | "completed"
  | "high";

/** @deprecated Use TodoListFilter. */
export type TodoTab = TodoListFilter;

export type FilterOption =
  | "all"
  | "completed"
  | "pending"
  | "high"
  | "medium"
  | "low"
  | "overdue";

export type SortOption = "newest" | "oldest" | "dueDate" | "priority" | "alphabetical";

export interface ResourceLink {
  label: string;
  url: string;
}

export interface Project {
  id: string;
  name: string;
  description: string;
  startDate: string | null;
  deadline: string | null;
  resourceLinks: ResourceLink[];
  createdAt: string;
  updatedAt: string;
  lists: { id: string; name: string; status: TaskListStatus }[];
  listCount: number;
  taskCount: number;
  completedCount: number;
}

export interface ProjectInput {
  name: string;
  description?: string;
  startDate?: string | null;
  deadline?: string | null;
  resourceLinks?: ResourceLink[];
}

export type TaskListStatus = "not_started" | "running" | "on_hold" | "completed";

export type ProjectStatus =
  | "empty"
  | "not_started"
  | "active"
  | "in_progress"
  | "on_hold"
  | "completed";

export type ProjectActivityType =
  | "list_created"
  | "list_status_changed"
  | "list_updated"
  | "list_deleted";

export interface ProjectActivity {
  id: string;
  projectId: string;
  taskListId: string | null;
  taskListName: string;
  activityType: ProjectActivityType;
  oldValue: string | null;
  newValue: string | null;
  description: string;
  createdAt: string;
}

export interface TaskList {
  id: string;
  projectId: string;
  name: string;
  description: string;
  status: TaskListStatus;
  startDate: string | null;
  deadline: string | null;
  position: number;
  createdAt: string;
  updatedAt: string;
  taskCount: number;
  completedCount: number;
}

export interface TaskListInput {
  name: string;
  description?: string;
  status?: TaskListStatus;
  startDate?: string | null;
  deadline?: string | null;
}

export interface Todo {
  id: string;
  listId: string;
  title: string;
  description: string;
  completed: boolean;
  priority: Priority;
  dueDate: string | null;
  tags: string[];
  createdAt: string;
  updatedAt: string;
}

export interface TodoInput {
  listId?: string;
  title: string;
  description: string;
  priority: Priority;
  dueDate: string | null;
  tags: string[];
  completed?: boolean;
}

export interface DashboardStats {
  total: number;
  completed: number;
  pending: number;
  overdue: number;
  highPriority: number;
  today: number;
}

export interface TodoNavState {
  screen: TodoScreen;
  projectId: string | null;
  listId: string | null;
  filter: TodoListFilter;
}
