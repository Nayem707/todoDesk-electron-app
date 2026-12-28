import { useMemo } from "react";
import {
  AlarmClock,
  ArrowDown,
  ArrowDownAZ,
  ArrowDownWideNarrow,
  ArrowUpNarrowWide,
  CalendarClock,
  CalendarDays,
  CheckCircle2,
  Circle,
  Flag,
  Flame,
  ListPlus,
  ListTodo,
  Sun,
  type LucideIcon,
} from "lucide-react";
import { FilterDropdown } from "../../../components/ui/FilterDropdown";
import type { FilterOption, SortOption, Todo } from "../types/todo";
import { matchesFilter } from "../utils/todoFilters";

const FILTERS: { id: FilterOption; label: string; icon: LucideIcon }[] = [
  { id: "all", label: "All", icon: ListTodo },
  { id: "pending", label: "Pending", icon: Circle },
  { id: "completed", label: "Completed", icon: CheckCircle2 },
  { id: "high", label: "High Priority", icon: Flame },
  { id: "medium", label: "Medium Priority", icon: Flag },
  { id: "low", label: "Low Priority", icon: ArrowDown },
  { id: "today", label: "Today", icon: Sun },
  { id: "upcoming", label: "Upcoming", icon: CalendarClock },
  { id: "overdue", label: "Overdue", icon: AlarmClock },
  { id: "additional", label: "Additional", icon: ListPlus },
];

const SORTS: { id: SortOption; label: string; icon: LucideIcon }[] = [
  { id: "newest", label: "Newest", icon: ArrowDownWideNarrow },
  { id: "oldest", label: "Oldest", icon: ArrowUpNarrowWide },
  { id: "dueDate", label: "Due Date", icon: CalendarDays },
  { id: "priority", label: "Priority", icon: Flag },
  { id: "alphabetical", label: "Alphabetical", icon: ArrowDownAZ },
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
      <FilterDropdown
        items={filters}
        value={filter}
        onChange={onFilterChange}
        ariaLabel="Filter tasks"
      />
      <FilterDropdown
        items={SORTS}
        value={sort}
        onChange={onSortChange}
        ariaLabel="Sort tasks"
        className="w-40"
      />
    </div>
  );
}
