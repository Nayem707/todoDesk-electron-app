import { useEffect, useMemo, useState, type RefObject } from "react";
import { toast } from "sonner";
import { ClipboardFilterBar } from "./components/ClipboardFilterBar";
import { ClipboardItemCard } from "./components/ClipboardItemCard";
import { EmptyState } from "../../components/ui/EmptyState";
import { SearchBar } from "../../components/ui/SearchBar";
import { clipboardService, queryClipboardItems } from "./services/clipboardService";
import { patchAppSession } from "../../session/sessionClient";
import { useClipboard } from "./store/ClipboardProvider";
import { clipboardUi } from "./session";
import type {
  ClipboardFilter,
  ClipboardItemSummary,
  ClipboardSort,
} from "./types/clipboard";
import { getErrorMessage } from "../../utils/errors";

interface ClipboardPageProps {
  searchRef: RefObject<HTMLInputElement | null>;
}

const SORT_LABELS: Record<ClipboardSort, string> = {
  lastCopiedDesc: "newest first",
  lastCopiedAsc: "oldest first",
  copyCountDesc: "most used first",
  copyCountAsc: "least used first",
};

export function ClipboardPage({ searchRef }: ClipboardPageProps) {
  const { items, loading, copyAgain, deleteItem, togglePin } = useClipboard();
  const [search, setSearchState] = useState(clipboardUi.search);
  const [filter, setFilterState] = useState<ClipboardFilter>(clipboardUi.filter);
  const [sort, setSortState] = useState<ClipboardSort>(clipboardUi.sort);
  const [searchResults, setSearchResults] = useState<ClipboardItemSummary[] | null>(null);

  const setSearch = (value: string) => {
    clipboardUi.search = value;
    setSearchState(value);
    patchAppSession({ clipboard: { ...clipboardUi, search: value } });
  };
  const setFilter = (value: ClipboardFilter) => {
    clipboardUi.filter = value;
    setFilterState(value);
    patchAppSession({ clipboard: { ...clipboardUi, filter: value } });
  };
  const setSort = (value: ClipboardSort) => {
    clipboardUi.sort = value;
    setSortState(value);
    patchAppSession({ clipboard: { ...clipboardUi, sort: value } });
  };

  useEffect(() => {
    const query = search.trim();
    if (!query) {
      setSearchResults(null);
      return;
    }

    let cancelled = false;
    const timer = setTimeout(() => {
      void clipboardService
        .search(query)
        .then((next) => {
          if (!cancelled) {
            setSearchResults(next);
          }
        })
        .catch((error) => {
          console.error("[clipboard] search failed", error);
          if (!cancelled) {
            toast.error(getErrorMessage(error, "Could not search clipboard history."));
          }
        });
    }, 150);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [search, items]);

  const visible = useMemo(
    () => queryClipboardItems(searchResults ?? items, { filter, sort }),
    [items, searchResults, filter, sort]
  );

  return (
    <div className="mx-auto max-w-4xl space-y-5 p-6">
      <div>
        <h1 className="text-2xl font-semibold">Clipboard</h1>
        <p className="mt-1 text-sm text-[rgb(var(--muted))]">
          {loading
            ? "Loading clipboard history…"
            : `${visible.length} ${visible.length === 1 ? "item" : "items"} · ${SORT_LABELS[sort]}`}
        </p>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
        <SearchBar
          value={search}
          onChange={setSearch}
          inputRef={searchRef}
          placeholder="Search copied text"
        />
        <ClipboardFilterBar
          filter={filter}
          sort={sort}
          onFilterChange={setFilter}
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
      ) : visible.length === 0 ? (
        <EmptyState
          title={
            search || filter === "pinned"
              ? "No matching clipboard items"
              : "No clipboard history yet"
          }
          description={
            search
              ? "Try a different search, filter, or sort."
              : filter === "pinned"
                ? "Pin an item to see it here."
                : "Copy text anywhere on this computer and it will appear here."
          }
        />
      ) : (
        <div className="space-y-3">
          {visible.map((item) => (
            <ClipboardItemCard
              key={item.id}
              item={item}
              onCopyAgain={(next) => void copyAgain(next.id)}
              onDelete={(next) => void deleteItem(next.id)}
              onTogglePin={(next) => void togglePin(next.id)}
            />
          ))}
        </div>
      )}
    </div>
  );
}