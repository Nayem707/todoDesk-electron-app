import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { toast } from "sonner";
import { todoService } from "../services/todoService";
import { todoNav } from "./todoNav";
import type {
  DashboardStats,
  Project,
  ProjectInput,
  TaskList,
  TaskListInput,
  Todo,
  TodoInput,
} from "../types/todo";
import { computeTodoStats, withListCounts } from "../utils/todoStats";
import { getErrorMessage } from "../../../utils/errors";

interface TodoContextValue {
  projects: Project[];
  lists: TaskList[];
  todos: Todo[];
  stats: DashboardStats | null;
  loading: boolean;
  refreshing: boolean;
  activeProjectId: string | null;
  activeListId: string | null;
  setActiveProjectId: (id: string | null) => void;
  setActiveListId: (id: string | null) => void;
  createProject: (input: ProjectInput) => Promise<Project | null>;
  updateProject: (id: string, input: Partial<ProjectInput>) => Promise<Project | null>;
  deleteProject: (id: string) => Promise<boolean>;
  createTaskList: (projectId: string, input: TaskListInput) => Promise<TaskList | null>;
  updateTaskList: (id: string, input: Partial<TaskListInput>) => Promise<TaskList | null>;
  deleteTaskList: (id: string) => Promise<boolean>;
  createTodo: (input: TodoInput) => Promise<Todo | null>;
  updateTodo: (id: string, input: Partial<TodoInput>) => Promise<Todo | null>;
  deleteTodo: (id: string) => Promise<boolean>;
  toggleTodo: (id: string) => Promise<void>;
  clearCompleted: () => Promise<boolean>;
  clearAll: () => Promise<boolean>;
  refresh: () => Promise<void>;
}

const emptyStats: DashboardStats = {
  total: 0,
  completed: 0,
  pending: 0,
  overdue: 0,
  highPriority: 0,
  today: 0,
};

const TodoContext = createContext<TodoContextValue | null>(null);

export function TodoProvider({ children }: { children: ReactNode }) {
  const [projects, setProjects] = useState<Project[]>([]);
  const [lists, setLists] = useState<TaskList[]>([]);
  const [todos, setTodos] = useState<Todo[]>([]);
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [activeProjectId, setActiveProjectId] = useState<string | null>(
    todoNav.projectId
  );
  const [activeListId, setActiveListId] = useState<string | null>(todoNav.listId);
  const [listsEpoch, setListsEpoch] = useState(0);
  const todosRef = useRef<Todo[]>([]);
  const listsRef = useRef<TaskList[]>([]);
  const activeProjectIdRef = useRef(activeProjectId);
  const activeListIdRef = useRef(activeListId);
  todosRef.current = todos;
  listsRef.current = lists;
  activeProjectIdRef.current = activeProjectId;
  activeListIdRef.current = activeListId;

  const applyTodos = useCallback((nextTodos: Todo[]) => {
    todosRef.current = nextTodos;
    setTodos(nextTodos);
    setStats(computeTodoStats(nextTodos));
    setLists((current) => {
      const nextLists = withListCounts(current, nextTodos);
      listsRef.current = nextLists;
      return nextLists;
    });
  }, []);

  const syncProjects = useCallback(async () => {
    try {
      setProjects(await todoService.getProjects());
    } catch (error) {
      console.error("[todos] project counts failed", error);
    }
  }, []);

  const refresh = useCallback(async (reloadLists = false) => {
    setRefreshing(true);
    try {
      const [nextProjects, nextTodos, nextStats] = await Promise.all([
        todoService.getProjects(),
        todoService.getAll(),
        todoService.getStats(),
      ]);
      setProjects(nextProjects);
      todosRef.current = nextTodos;
      setTodos(nextTodos);
      setStats(nextStats);

      const projectId = activeProjectIdRef.current;
      if (projectId && !nextProjects.some((project) => project.id === projectId)) {
        setActiveProjectId(null);
        setActiveListId(null);
        listsRef.current = [];
        setLists([]);
      } else if (reloadLists && projectId) {
        setListsEpoch((current) => current + 1);
      }
    } catch (error) {
      console.error("[todos] refresh failed", error);
      toast.error(getErrorMessage(error, "Could not load tasks."));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    if (!activeProjectId) {
      listsRef.current = [];
      setLists([]);
      return;
    }
    let cancelled = false;
    void todoService
      .getTaskLists(activeProjectId)
      .then((nextLists) => {
        if (!cancelled) {
          listsRef.current = nextLists;
          setLists(nextLists);
          const listId = activeListIdRef.current;
          if (listId && !nextLists.some((list) => list.id === listId)) {
            setActiveListId(null);
          }
        }
      })
      .catch((error) => {
        console.error("[todos] list load failed", error);
        toast.error(getErrorMessage(error, "Could not load task lists."));
      });
    return () => {
      cancelled = true;
    };
  }, [activeProjectId, listsEpoch]);

  const createProject = useCallback(
    async (input: ProjectInput) => {
      try {
        const created = await todoService.createProject(input);
        setProjects((current) => [...current, created]);
        toast.success("Project created");
        return created;
      } catch (error) {
        console.error("[todos] create project failed", error);
        toast.error(getErrorMessage(error, "Could not create project."));
        return null;
      }
    },
    []
  );

  const updateProject = useCallback(
    async (id: string, input: Partial<ProjectInput>) => {
      try {
        const updated = await todoService.updateProject(id, input);
        setProjects((current) =>
          current.map((project) => (project.id === id ? updated : project))
        );
        toast.success("Project updated");
        return updated;
      } catch (error) {
        console.error("[todos] update project failed", error);
        toast.error(getErrorMessage(error, "Could not update project."));
        return null;
      }
    },
    []
  );

  const deleteProject = useCallback(
    async (id: string) => {
      try {
        await todoService.deleteProject(id);
        if (activeProjectIdRef.current === id) {
          setActiveProjectId(null);
          setActiveListId(null);
        }
        setProjects((current) => current.filter((project) => project.id !== id));
        const remainingLists = listsRef.current.filter((list) => list.projectId !== id);
        const removedListIds = new Set(
          listsRef.current.filter((list) => list.projectId === id).map((list) => list.id)
        );
        listsRef.current = remainingLists;
        setLists(remainingLists);
        if (removedListIds.size > 0) {
          applyTodos(todosRef.current.filter((todo) => !removedListIds.has(todo.listId)));
        } else {
          const nextTodos = await todoService.getAll();
          applyTodos(nextTodos);
        }
        toast.success("Project deleted");
        return true;
      } catch (error) {
        console.error("[todos] delete project failed", error);
        toast.error(getErrorMessage(error, "Could not delete project."));
        await refresh(true);
        return false;
      }
    },
    [applyTodos, refresh]
  );

  const createTaskList = useCallback(
    async (projectId: string, input: TaskListInput) => {
      try {
        const created = await todoService.createTaskList(projectId, input);
        if (activeProjectIdRef.current === projectId) {
          setLists((current) => {
            const nextLists = [...current, created];
            listsRef.current = nextLists;
            return nextLists;
          });
        }
        setProjects((current) =>
          current.map((project) =>
            project.id === projectId
              ? {
                  ...project,
                  listCount: project.listCount + 1,
                  lists: [
                    ...project.lists,
                    { id: created.id, name: created.name, status: created.status },
                  ],
                }
              : project
          )
        );
        toast.success("Task list created");
        return created;
      } catch (error) {
        console.error("[todos] create list failed", error);
        toast.error(getErrorMessage(error, "Could not create task list."));
        return null;
      }
    },
    []
  );

  const updateTaskList = useCallback(
    async (id: string, input: Partial<TaskListInput>) => {
      try {
        const updated = await todoService.updateTaskList(id, input);
        setLists((current) => {
          const nextLists = current.map((list) => (list.id === id ? updated : list));
          listsRef.current = nextLists;
          return nextLists;
        });
        setProjects((current) =>
          current.map((project) =>
            project.id === updated.projectId
              ? {
                  ...project,
                  lists: project.lists.map((list) =>
                    list.id === id ? { id, name: updated.name, status: updated.status } : list
                  ),
                }
              : project
          )
        );
        toast.success("Task list updated");
        return updated;
      } catch (error) {
        console.error("[todos] update list failed", error);
        toast.error(getErrorMessage(error, "Could not update task list."));
        return null;
      }
    },
    []
  );

  const deleteTaskList = useCallback(
    async (id: string) => {
      try {
        const existing = listsRef.current.find((list) => list.id === id);
        await todoService.deleteTaskList(id);
        if (activeListIdRef.current === id) {
          setActiveListId(null);
        }
        setLists((current) => {
          const nextLists = current.filter((list) => list.id !== id);
          listsRef.current = nextLists;
          return nextLists;
        });
        applyTodos(todosRef.current.filter((todo) => todo.listId !== id));
        if (existing) {
          setProjects((current) =>
            current.map((project) =>
              project.id === existing.projectId
                ? {
                    ...project,
                    listCount: Math.max(0, project.listCount - 1),
                    lists: project.lists.filter((list) => list.id !== id),
                    taskCount: Math.max(0, project.taskCount - existing.taskCount),
                    completedCount: Math.max(
                      0,
                      project.completedCount - existing.completedCount
                    ),
                  }
                : project
            )
          );
        } else {
          await syncProjects();
        }
        toast.success("Task list deleted");
        return true;
      } catch (error) {
        console.error("[todos] delete list failed", error);
        toast.error(getErrorMessage(error, "Could not delete task list."));
        await refresh(true);
        return false;
      }
    },
    [applyTodos, refresh, syncProjects]
  );

  const createTodo = useCallback(
    async (input: TodoInput) => {
      try {
        const created = await todoService.create(input);
        applyTodos([created, ...todosRef.current]);
        await syncProjects();
        toast.success("Task created");
        return created;
      } catch (error) {
        console.error("[todos] create failed", error);
        toast.error(getErrorMessage(error, "Could not create task."));
        return null;
      }
    },
    [applyTodos, syncProjects]
  );

  const updateTodo = useCallback(
    async (id: string, input: Partial<TodoInput>) => {
      try {
        const updated = await todoService.update(id, input);
        applyTodos(todosRef.current.map((todo) => (todo.id === id ? updated : todo)));
        await syncProjects();
        toast.success("Task updated");
        return updated;
      } catch (error) {
        console.error("[todos] update failed", error);
        toast.error(getErrorMessage(error, "Could not update task."));
        return null;
      }
    },
    [applyTodos, syncProjects]
  );

  const deleteTodo = useCallback(
    async (id: string) => {
      try {
        await todoService.remove(id);
        applyTodos(todosRef.current.filter((todo) => todo.id !== id));
        await syncProjects();
        toast.success("Task deleted");
        return true;
      } catch (error) {
        console.error("[todos] delete failed", error);
        toast.error(getErrorMessage(error, "Could not delete task."));
        return false;
      }
    },
    [applyTodos, syncProjects]
  );

  const toggleTodo = useCallback(
    async (id: string) => {
      try {
        const updated = await todoService.toggle(id);
        applyTodos(todosRef.current.map((todo) => (todo.id === id ? updated : todo)));
        await syncProjects();
      } catch (error) {
        console.error("[todos] toggle failed", error);
        toast.error(getErrorMessage(error, "Could not update task status."));
      }
    },
    [applyTodos, syncProjects]
  );

  const clearCompleted = useCallback(async () => {
    try {
      await todoService.clearCompleted();
      applyTodos(todosRef.current.filter((todo) => !todo.completed));
      await syncProjects();
      toast.success("Completed tasks cleared");
      return true;
    } catch (error) {
      console.error("[todos] clear completed failed", error);
      toast.error(getErrorMessage(error, "Could not clear completed tasks."));
      await refresh(true);
      return false;
    }
  }, [applyTodos, refresh, syncProjects]);

  const clearAll = useCallback(async () => {
    try {
      await todoService.clearAll();
      applyTodos([]);
      await syncProjects();
      toast.success("All tasks cleared");
      return true;
    } catch (error) {
      console.error("[todos] clear all failed", error);
      toast.error(getErrorMessage(error, "Could not clear tasks."));
      await refresh(true);
      return false;
    }
  }, [applyTodos, refresh, syncProjects]);

  const value = useMemo(
    () => ({
      projects,
      lists,
      todos,
      stats: stats ?? emptyStats,
      loading,
      refreshing,
      activeProjectId,
      activeListId,
      setActiveProjectId,
      setActiveListId,
      createProject,
      updateProject,
      deleteProject,
      createTaskList,
      updateTaskList,
      deleteTaskList,
      createTodo,
      updateTodo,
      deleteTodo,
      toggleTodo,
      clearCompleted,
      clearAll,
      refresh,
    }),
    [
      projects,
      lists,
      todos,
      stats,
      loading,
      refreshing,
      activeProjectId,
      activeListId,
      createProject,
      updateProject,
      deleteProject,
      createTaskList,
      updateTaskList,
      deleteTaskList,
      createTodo,
      updateTodo,
      deleteTodo,
      toggleTodo,
      clearCompleted,
      clearAll,
      refresh,
    ]
  );

  return <TodoContext.Provider value={value}>{children}</TodoContext.Provider>;
}

export function useTodos() {
  const context = useContext(TodoContext);
  if (!context) {
    throw new Error("useTodos must be used within TodoProvider");
  }
  return context;
}
