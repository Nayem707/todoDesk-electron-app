import { useMemo, useState, type RefObject } from "react";
import { ArrowLeft, Plus } from "lucide-react";
import { FilterBar } from "./components/FilterBar";
import { SearchBar } from "../../components/ui/SearchBar";
import { TodoList } from "./components/TodoList";
import { useTodos } from "./store/TodoProvider";
import type { FilterOption, SortOption, Todo } from "./types/todo";
import { queryTodos } from "./utils/todoFilters";

interface TasksPageProps {
  listId: string;
  listName: string;
  projectName: string;
  searchRef: RefObject<HTMLInputElement | null>;
  onBack: () => void;
  onCreate: () => void;
  onEdit: (todo: Todo) => void;
  onDelete: (todo: Todo) => void;
}

export function TasksPage({
  listId,
  listName,
  projectName,
  searchRef,
  onBack,
  onCreate,
  onEdit,
  onDelete,
}: TasksPageProps) {
  const { todos, loading, toggleTodo } = useTodos();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<FilterOption>("all");
  const [sort, setSort] = useState<SortOption>("newest");
  const filtered = Boolean(search) || statusFilter !== "all";

  const listTodos = useMemo(
    () => todos.filter((todo) => todo.listId === listId),
    [todos, listId]
  );

  const visible = useMemo(
    () =>
      queryTodos(listTodos, {
        search,
        filter: statusFilter,
        sort,
      }),
    [listTodos, search, statusFilter, sort]
  );

  return (
    <div className="mx-auto max-w-4xl space-y-5 p-6">
      <div className="flex items-end justify-between gap-4">
        <div className="min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="mb-3 inline-flex items-center gap-1.5 text-sm text-[rgb(var(--muted))] hover:text-[rgb(var(--text))]"
          >
            <ArrowLeft size={14} />
            {projectName}
          </button>
          <h1 className="truncate text-2xl font-semibold">{listName}</h1>
          <p className="mt-1 text-sm text-[rgb(var(--muted))]">
            {loading ? "Loading tasks…" : `${visible.length} shown`}
          </p>
        </div>
        <button
          type="button"
          onClick={onCreate}
          className="inline-flex shrink-0 items-center gap-2 rounded-lg bg-[rgb(var(--accent))] px-3 py-2 text-sm font-medium text-[rgb(var(--accent-foreground))]"
        >
          <Plus size={16} />
          New Task
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <SearchBar value={search} onChange={setSearch} inputRef={searchRef} />
        <FilterBar
          todos={listTodos}
          filter={statusFilter}
          sort={sort}
          onFilterChange={setStatusFilter}
          onSortChange={setSort}
        />
      </div>

      {loading ? (
        <div className="space-y-3">
          {Array.from({ length: 4 }).map((_, index) => (
            <div
              key={index}
              className="h-24 animate-pulse rounded-2xl bg-black/10 dark:bg-white/10"
            />
          ))}
        </div>
      ) : (
        <TodoList
          todos={visible}
          emptyTitle={filtered ? "No matching tasks" : "No tasks yet"}
          emptyDescription={
            filtered
              ? "Try a different search, filter, or sort."
              : "Create a task in this list to get started."
          }
          action={
            <button
              type="button"
              onClick={onCreate}
              className="rounded-lg bg-[rgb(var(--accent))] px-3 py-2 text-sm font-medium text-[rgb(var(--accent-foreground))]"
            >
              New Task
            </button>
          }
          onToggle={(todo) => void toggleTodo(todo.id)}
          onEdit={onEdit}
          onDelete={onDelete}
        />
      )}
    </div>
  );
}
