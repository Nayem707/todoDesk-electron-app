import { useMemo } from "react";
import type { FilterOption, SortOption, Todo } from "../types/todo";
import { matchesFilter } from "../utils/todoFilters";

const FILTERS: { id: FilterOption; label: string }[] = [
  { id: "all", label: "All" },
  { id: "pending", label: "Pending" },
  { id: "completed", label: "Completed" },
  { id: "high", label: "High Priority" },
  { id: "medium", label: "Medium Priority" },
  { id: "low", label: "Low Priority" },
  { id: "today", label: "Today" },
  { id: "upcoming", label: "Upcoming" },
  { id: "overdue", label: "Overdue" },
  { id: "additional", label: "Additional" },
];

const SORTS: { id: SortOption; label: string }[] = [
  { id: "newest", label: "Newest" },
  { id: "oldest", label: "Oldest" },
  { id: "dueDate", label: "Due Date" },
  { id: "priority", label: "Priority" },
  { id: "alphabetical", label: "Alphabetical" },
];

interface FilterBarProps {
  todos: Todo[];
  filter: FilterOption;
  sort: SortOption;
  onFilterChange: (value: FilterOption) => void;
  onSortChange: (value: SortOption) => void;
}

export function FilterBar({ todos, filter, sort, onFilterChange, onSortChange }: FilterBarProps) {
  const filters = useMemo(
    () =>
      FILTERS.map((item) => ({
        ...item,
        count: todos.filter((todo) => matchesFilter(todo, item.id)).length,
      })),
    [todos]
  );

  return (
    <div className="flex flex-wrap items-center gap-2">
      <select
        value={filter}
        onChange={(event) => onFilterChange(event.target.value as FilterOption)}
        className="rounded-lg border border-[rgb(var(--border))] bg-[rgb(var(--surface))] px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-[rgb(var(--accent))]"
        aria-label="Filter tasks"
      >
        {filters.map((item) => (
          <option key={item.id} value={item.id}>
            {item.label} ({item.count})
          </option>
        ))}
      </select>
      <select
        value={sort}
        onChange={(event) => onSortChange(event.target.value as SortOption)}
        className="rounded-lg border border-[rgb(var(--border))] bg-[rgb(var(--surface))] px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-[rgb(var(--accent))]"
        aria-label="Sort tasks"
      >
        {SORTS.map((item) => (
          <option key={item.id} value={item.id}>
            {item.label}
          </option>
        ))}
      </select>
    </div>
  );
}
