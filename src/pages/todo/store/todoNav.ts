import { patchAppSession } from "../../../session/sessionClient";
import type { TodoNavState } from "../types/todo";

/** Remembered across sidebar switches and app restarts. */
export const todoNav: TodoNavState = {
  screen: "projects",
  projectId: null,
  listId: null,
};

export function setTodoNav(patch: Partial<TodoNavState>) {
  Object.assign(todoNav, patch);
  patchAppSession({
    todo: {
      screen: todoNav.screen,
      projectId: todoNav.projectId,
      listId: todoNav.listId,
    },
  });
}
