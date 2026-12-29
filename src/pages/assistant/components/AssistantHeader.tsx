import { memo } from "react";
import { Eye, PanelLeft, Plus } from "lucide-react";

export const AssistantHeader = memo(function AssistantHeader({
  title,
  sending,
  analyzingImage,
  streamNotice,
  sidebarOpen,
  onToggleSidebar,
  onOpenSession,
  onNewChat,
}: {
  title: string;
  sending: boolean;
  analyzingImage: boolean;
  streamNotice: string;
  sidebarOpen: boolean;
  onToggleSidebar: () => void;
  onOpenSession: () => void;
  onNewChat: () => void;
}) {
  return (
    <header className="flex shrink-0 items-center gap-2 px-4 py-3">
      <button
        type="button"
        onClick={onToggleSidebar}
        className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[rgb(var(--muted))] hover:bg-black/5 hover:text-[rgb(var(--text))] dark:hover:bg-white/10"
        aria-label={sidebarOpen ? "Hide conversations" : "Show conversations"}
        title={sidebarOpen ? "Hide conversations" : "Show conversations"}
      >
        <PanelLeft size={16} />
      </button>
      <div className="min-w-0 flex-1">
        <h1 className="truncate text-sm font-medium">{title}</h1>
        {sending && (
          <p className="truncate text-xs text-[rgb(var(--muted))]">
            {streamNotice || (analyzingImage ? "Analyzing image…" : "Generating…")}
          </p>
        )}
      </div>
      {!sidebarOpen && (
        <button
          type="button"
          onClick={onNewChat}
          disabled={sending}
          className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2 text-sm text-[rgb(var(--muted))] hover:bg-black/5 hover:text-[rgb(var(--text))] disabled:opacity-40 dark:hover:bg-white/10"
        >
          <Plus size={15} />
          New chat
        </button>
      )}
      <button
        type="button"
        onClick={onOpenSession}
        className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[rgb(var(--muted))] hover:bg-black/5 hover:text-[rgb(var(--text))] dark:hover:bg-white/10"
        aria-label="View session activity"
        aria-haspopup="dialog"
        title="View session activity"
      >
        <Eye size={16} />
      </button>
    </header>
  );
});
