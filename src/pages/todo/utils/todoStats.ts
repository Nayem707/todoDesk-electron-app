import type { DashboardStats, TaskList, Todo } from "../types/todo";

export function computeTodoStats(todos: Todo[], now = new Date()): DashboardStats {
  const startOfToday = new Date(now);
  startOfToday.setHours(0, 0, 0, 0);
  const endOfToday = new Date(now);
  endOfToday.setHours(23, 59, 59, 999);
  const todayStart = startOfToday.toISOString();
  const todayEnd = endOfToday.toISOString();
  const nowIso = now.toISOString();

  let completed = 0;
  let pending = 0;
  let overdue = 0;
  let highPriority = 0;
  let today = 0;

  for (const todo of todos) {
    if (todo.completed) {
      completed += 1;
    } else {
      pending += 1;
      if (todo.dueDate && todo.dueDate < nowIso) {
        overdue += 1;
      }
      if (todo.priority === "high") {
        highPriority += 1;
      }
    }
    if (todo.dueDate && todo.dueDate >= todayStart && todo.dueDate <= todayEnd) {
      today += 1;
    }
  }

  return {
    total: todos.length,
    completed,
    pending,
    overdue,
    highPriority,
    today,
  };
}

export function withListCounts(lists: TaskList[], todos: Todo[]): TaskList[] {
  return lists.map((list) => {
    const listTodos = todos.filter((todo) => todo.listId === list.id);
    return {
      ...list,
      taskCount: listTodos.length,
      completedCount: listTodos.filter((todo) => todo.completed).length,
    };
  });
}
