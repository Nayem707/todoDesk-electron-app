import { setTodoNav } from "../store/todoNav";
import type { AppSession } from "../types/session";

/** Apply todo navigation before TodoPage mounts. Other features restore via their own exports called from App. */
export function applyTodoSession(session: AppSession) {
  if (!session.todo) {
    return;
  }
  setTodoNav({
    screen: session.todo.screen || "projects",
    projectId: session.todo.projectId ?? null,
    listId: session.todo.listId ?? null,
    filter: session.todo.filter || "all",
  });
}
