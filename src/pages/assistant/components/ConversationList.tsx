import { memo } from "react";
import { motion, useReducedMotion } from "motion/react";
import { Plus, Trash2 } from "lucide-react";
import { cn } from "../../../utils/cn";
import type { AiConversation } from "../types/ai";

export const ConversationList = memo(function ConversationList({
  open,
  conversations,
  activeId,
  loading,
  sending,
  onNewChat,
  onOpen,
  onDelete,
}: {
  open: boolean;
  conversations: AiConversation[];
  activeId: string | null;
  loading: boolean;
  sending: boolean;
  onNewChat: () => void;
  onOpen: (id: string) => void;
  onDelete: (id: string) => void;
}) {
  const reduceMotion = useReducedMotion();
  const transition = reduceMotion ? { duration: 0 } : { type: "spring" as const, visualDuration: 0.25, bounce: 0 };

  return (
    <motion.aside
      className="shrink-0 overflow-hidden bg-[rgb(var(--sidebar))]"
      initial={false}
      animate={{ width: open ? 240 : 0 }}
      transition={transition}
      aria-hidden={!open}
      inert={!open}
    >
      <motion.div
        className="flex h-full w-60 flex-col"
        initial={false}
        animate={{ x: open ? 0 : -240, opacity: open ? 1 : 0 }}
        transition={transition}
      >
        <div className="shrink-0 px-3 pt-3">
          <button
            type="button"
            onClick={onNewChat}
            disabled={sending}
            className="inline-flex w-full items-center gap-2 rounded-lg px-2 py-2 text-sm text-[rgb(var(--text))] hover:bg-black/5 disabled:opacity-40 dark:hover:bg-white/10"
          >
            <Plus size={16} />
            New chat
          </button>
        </div>
        <p className="px-5 pb-1 pt-3 text-[11px] font-medium text-[rgb(var(--muted))]">Recents</p>
        <div className="todo-scroll min-h-0 flex-1 space-y-0.5 px-2 pb-3">
          {loading ? (
            <p className="px-2 py-3 text-sm text-[rgb(var(--muted))]">Loading…</p>
          ) : conversations.length === 0 ? (
            <p className="px-2 py-3 text-sm text-[rgb(var(--muted))]">No conversations yet.</p>
          ) : (
            conversations.map((conversation) => (
              <div
                key={conversation.id}
                className={cn(
                  "group flex items-center gap-1 rounded-lg px-2 py-1.5",
                  activeId === conversation.id ? "bg-black/5 dark:bg-white/10" : "hover:bg-black/5 dark:hover:bg-white/5",
                )}
              >
                <button
                  type="button"
                  onClick={() => onOpen(conversation.id)}
                  disabled={sending}
                  className="min-w-0 flex-1 truncate text-left text-sm disabled:opacity-60"
                >
                  {conversation.title}
                </button>
                <button
                  type="button"
                  title="Delete conversation"
                  aria-label={`Delete ${conversation.title}`}
                  disabled={sending}
                  onClick={(event) => {
                    event.stopPropagation();
                    onDelete(conversation.id);
                  }}
                  className="rounded-md p-1 text-[rgb(var(--muted))] opacity-0 hover:text-[rgb(var(--danger))] group-hover:opacity-100 focus:opacity-100 disabled:opacity-0"
                >
                  <Trash2 size={13} />
                </button>
              </div>
            ))
          )}
        </div>
      </motion.div>
    </motion.aside>
  );
});
