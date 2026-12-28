import {
  ClipboardList,
  Eraser,
  FileText,
  GraduationCap,
  ListTodo,
  ScanSearch,
  Settings,
  Shield,
  Sparkles,
} from "lucide-react";
import { useClipboard } from "../pages/clipboard/store/ClipboardProvider";
import { useTodos } from "../pages/todo/store/TodoProvider";
import type { AppView } from "../types/app";
import { cn } from "../utils/cn";

interface SidebarProps {
  view: AppView;
  onViewChange: (view: AppView) => void;
}

const NAV: { id: AppView; label: string; icon: typeof ListTodo }[] = [
  { id: "todo", label: "Todo", icon: ListTodo },
  { id: "clipboard", label: "Clipboard", icon: ClipboardList },
  { id: "markdown", label: "Markdown", icon: FileText },
  { id: "assistant", label: "Assistant", icon: Sparkles },
  { id: "webAnalyze", label: "Web Analyze", icon: ScanSearch },
  { id: "scanner", label: "Scanner", icon: Shield },
  { id: "bgRemove", label: "BG Remover", icon: Eraser },
  { id: "quiz", label: "Quiz", icon: GraduationCap },
];

export function Sidebar({ view, onViewChange }: SidebarProps) {
  const { stats } = useTodos();
  const { items: clipboardItems } = useClipboard();

  const counts: Partial<Record<AppView, number>> = {
    todo: stats?.pending ?? 0,
    clipboard: clipboardItems.length,
  };

  return (
    <aside id="app-sidebar" className="flex w-60 shrink-0 flex-col border-r border-[rgb(var(--border))] bg-[rgb(var(--sidebar))]">
      <nav className="flex-1 space-y-0.5 px-3 pt-4">
        {NAV.map((item) => (
          <NavButton
            key={item.id}
            item={item}
            active={view === item.id}
            count={counts[item.id]}
            onClick={() => onViewChange(item.id)}
          />
        ))}
      </nav>

      <div className="px-3 pb-4">
        {Boolean(stats?.overdue) && (
          <p className="mb-2 px-3 text-xs text-[rgb(var(--danger))]">
            {stats?.overdue} overdue {stats?.overdue === 1 ? "task" : "tasks"}
          </p>
        )}
        <NavButton
          item={{ id: "settings", label: "Settings", icon: Settings }}
          active={view === "settings"}
          onClick={() => onViewChange("settings")}
        />
      </div>
    </aside>
  );
}

function NavButton({
  item,
  active,
  count,
  onClick,
}: {
  item: { id: AppView; label: string; icon: typeof ListTodo };
  active: boolean;
  count?: number;
  onClick: () => void;
}) {
  const Icon = item.icon;
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm transition",
        active
          ? "bg-[rgb(var(--surface))] font-medium text-[rgb(var(--text))] shadow-sm"
          : "text-[rgb(var(--muted))] hover:bg-black/5 hover:text-[rgb(var(--text))] dark:hover:bg-white/5"
      )}
    >
      <Icon size={16} />
      <span className="flex-1">{item.label}</span>
      {typeof count === "number" && (
        <span className="rounded-full bg-black/5 px-1.5 text-[11px] tabular-nums dark:bg-white/10">
          {count}
        </span>
      )}
    </button>
  );
}
