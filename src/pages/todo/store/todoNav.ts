import { patchAppSession } from "../session/sessionClient";
import type { TodoListFilter, TodoNavState } from "../pages/todo/types/todo";

/** Remembered across sidebar switches and app restarts. */
export const todoNav: TodoNavState = {
  screen: "projects",
  projectId: null,
  listId: null,
  filter: "all",
};

export function setTodoNav(patch: Partial<TodoNavState>) {
  Object.assign(todoNav, patch);
  patchAppSession({
    todo: {
      screen: todoNav.screen,
      projectId: todoNav.projectId,
      listId: todoNav.listId,
      filter: todoNav.filter,
    },
  });
}

export function setTodoFilter(filter: TodoListFilter) {
  todoNav.filter = filter;
  patchAppSession({ todo: { filter } });
}
