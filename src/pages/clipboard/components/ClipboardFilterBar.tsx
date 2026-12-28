import {
  ArrowDown01,
  ArrowDown10,
  ArrowDownWideNarrow,
  ArrowUpNarrowWide,
  type LucideIcon,
} from "lucide-react";
import { FilterDropdown } from "../../../components/ui/FilterDropdown";
import type { ClipboardFilter, ClipboardSort } from "../types/clipboard";
import { cn } from "../../../utils/cn";

const FILTERS: { id: ClipboardFilter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "pinned", label: "Pin" },
];

const SORTS: { id: ClipboardSort; label: string; icon: LucideIcon }[] = [
  { id: "lastCopiedDesc", label: "Last Copied ↓", icon: ArrowDownWideNarrow },
  { id: "lastCopiedAsc", label: "Last Copied ↑", icon: ArrowUpNarrowWide },
  { id: "copyCountDesc", label: "Copy Count ↓", icon: ArrowDown10 },
  { id: "copyCountAsc", label: "Copy Count ↑", icon: ArrowDown01 },
];

interface ClipboardFilterBarProps {
  filter: ClipboardFilter;
  sort: ClipboardSort;
  onFilterChange: (value: ClipboardFilter) => void;
  onSortChange: (value: ClipboardSort) => void;
}

export function ClipboardFilterBar({
  filter,
  sort,
  onFilterChange,
  onSortChange,
}: ClipboardFilterBarProps) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <div
        role="group"
        aria-label="Clipboard filter"
        className="flex items-center rounded-lg border border-[rgb(var(--border))] bg-[rgb(var(--surface))] p-0.5"
      >
        {FILTERS.map((item) => {
          const active = filter === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onFilterChange(item.id)}
              className={cn(
                "rounded-md px-3 py-1.5 text-sm transition",
                active
                  ? "bg-[rgb(var(--accent))] font-medium text-[rgb(var(--accent-foreground))]"
                  : "text-[rgb(var(--muted))] hover:text-[rgb(var(--text))]"
              )}
            >
              {item.label}
            </button>
          );
        })}
      </div>

      <FilterDropdown
        items={SORTS}
        value={sort}
        onChange={onSortChange}
        ariaLabel="Sort clipboard items"
        className="w-44"
      />
    </div>
  );
}
