import { ChevronDown, ChevronUp, Download, Sparkles } from "lucide-react";
import { memo, useEffect, useRef, useState, type RefObject } from "react";
import { EmptyState } from "../../../components/ui/EmptyState";
import { cn } from "../../../utils/cn";
import type { AiMessage, AiStatus } from "../types/ai";
import { messageKey } from "../utils/assistantUi";
import { ChatMarkdown } from "./ChatMarkdown";

export const ChatThread = memo(function ChatThread({
  listRef,
  loading,
  empty,
  messages,
  streamText,
  streamNotice,
  sending,
  analyzingImage,
  generatingImage,
  status,
}: {
  listRef: RefObject<HTMLDivElement | null>;
  loading: boolean;
  empty: boolean;
  messages: AiMessage[];
  streamText: string | null;
  streamNotice: string;
  sending: boolean;
  analyzingImage: boolean;
  generatingImage: boolean;
  status: AiStatus | null;
}) {
  return (
    <div ref={listRef} className="todo-scroll min-h-0 flex-1 px-4 py-5 sm:px-6 lg:px-8">
      {loading ? (
        <p className="text-sm text-[rgb(var(--muted))]">Loading conversation…</p>
      ) : empty ? (
        <div className="flex h-full items-center justify-center">
          <EmptyState
            title="Ask the assistant"
            description={`${
              status?.persistConversations === false
                ? "New conversations are removed when TodoDesk closes."
                : "Conversations are saved locally and survive restarts."
            }${status?.model ? ` Using ${status.model}${status.provider ? ` on ${status.provider}` : ""}.` : ""}`}
            action={
              <span className="inline-flex items-center gap-2 text-sm text-[rgb(var(--muted))]">
                <Sparkles size={15} />
                Try “Summarize my day” or paste text to explain.
              </span>
            }
          />
        </div>
      ) : (
        <div className="mx-auto flex w-full max-w-3xl flex-col gap-3">
          {messages.map((message) => (
            <MessageBubble key={messageKey(message)} message={message} />
          ))}
          {streamText ? <StreamingBubble content={streamText} /> : null}
          {sending && !streamText ? (
            <TypingIndicator label={streamNotice || (analyzingImage ? "Analyzing image…" : generatingImage ? "Generating image…" : undefined)} />
          ) : null}
        </div>
      )}
    </div>
  );
});

const MessageBubble = memo(function MessageBubble({ message }: { message: AiMessage }) {
  const isUser = message.role === "user";
  return (
    <article
      aria-label={isUser ? "You" : "Assistant"}
      className={cn(
        "text-sm leading-6",
        isUser
          ? "ml-auto max-w-[85%] rounded-2xl bg-[rgb(var(--surface))] px-4 py-2.5 text-[rgb(var(--text))]"
          : "mr-auto w-full max-w-full py-1",
      )}
    >
      {isUser && message.imageUrl ? (
        <img src={message.imageUrl} alt="Attached" className="mb-2 max-h-64 w-full rounded-xl object-contain bg-black/10" />
      ) : null}
      {isUser && message.imageMissing ? (
        <p className="mb-2 text-xs opacity-80">Attached image is missing on disk.</p>
      ) : null}
      {isUser ? (
        <CollapsibleUserText content={message.content} />
      ) : message.imageUrl ? (
        <figure className="w-fit max-w-full">
          <img
            src={message.imageUrl}
            alt="Generated"
            className="max-h-[min(28rem,50vh)] max-w-full rounded-2xl border border-[rgb(var(--border))] object-contain"
            onLoad={(event) => {
              // Images decode after the thread has scrolled, so keep the newest one in view.
              const list = event.currentTarget.closest<HTMLElement>(".todo-scroll");
              if (list && list.scrollHeight - list.scrollTop - list.clientHeight < event.currentTarget.clientHeight + 80) {
                list.scrollTop = list.scrollHeight;
              }
            }}
          />
          <a
            href={message.imageUrl}
            download={`tododesk-image.${message.imageMime?.split("/")[1]?.replace("jpeg", "jpg") ?? "png"}`}
            className="mt-2 inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-[13px] text-[rgb(var(--muted))] hover:bg-black/5 hover:text-[rgb(var(--text))] dark:hover:bg-white/10"
          >
            <Download size={14} />
            Save image
          </a>
        </figure>
      ) : message.imageMissing ? (
        <p className="text-xs text-[rgb(var(--muted))]">Generated image is missing on disk.</p>
      ) : (
        <ChatMarkdown content={message.content} />
      )}
    </article>
  );
});

const USER_MESSAGE_COLLAPSED_LINES = 8;

function CollapsibleUserText({ content }: { content: string }) {
  const [expanded, setExpanded] = useState(false);
  const [overflows, setOverflows] = useState(false);
  const [maxHeightPx, setMaxHeightPx] = useState(0);
  const textRef = useRef<HTMLParagraphElement | null>(null);

  useEffect(() => {
    setExpanded(false);
  }, [content]);

  useEffect(() => {
    const el = textRef.current;
    if (!el) {
      return;
    }
    const measure = () => {
      const styles = window.getComputedStyle(el);
      const lineHeight = Number.parseFloat(styles.lineHeight) || 24;
      const limit = Math.ceil(lineHeight * USER_MESSAGE_COLLAPSED_LINES);
      const previousMaxHeight = el.style.maxHeight;
      const previousOverflow = el.style.overflow;
      el.style.maxHeight = "none";
      el.style.overflow = "visible";
      const fullHeight = el.scrollHeight;
      el.style.maxHeight = previousMaxHeight;
      el.style.overflow = previousOverflow;
      setMaxHeightPx((current) => (current === limit ? current : limit));
      setOverflows(fullHeight > limit + 1);
    };
    measure();
    const frame = requestAnimationFrame(measure);
    const observer = new ResizeObserver(() => requestAnimationFrame(measure));
    observer.observe(el);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, [content]);

  const collapsed = !expanded && overflows && maxHeightPx > 0;

  return (
    <div>
      <div className="relative">
        <p
          ref={textRef}
          className="select-text whitespace-pre-wrap break-words leading-6"
          style={collapsed ? { maxHeight: `${maxHeightPx}px`, overflow: "hidden" } : undefined}
        >
          {content}
        </p>
        {collapsed && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-[rgb(var(--surface))] via-[rgb(var(--surface))]/85 to-transparent"
          />
        )}
      </div>
      {overflows && (
        <button
          type="button"
          onClick={() => setExpanded((value) => !value)}
          className="relative z-[1] mt-2 inline-flex items-center gap-1 text-[13px] font-semibold text-[rgb(var(--text))] opacity-80 hover:opacity-100"
        >
          {expanded ? "Show less" : "Show more"}
          {expanded ? <ChevronUp size={16} strokeWidth={2.5} /> : <ChevronDown size={16} strokeWidth={2.5} />}
        </button>
      )}
    </div>
  );
}

function StreamingBubble({ content }: { content: string }) {
  if (!content) {
    return null;
  }
  return (
    <article aria-label="Assistant" className="mr-auto w-full max-w-full py-1 text-sm leading-6">
      <ChatMarkdown content={content} />
      <span className="mt-1 inline-block h-4 w-0.5 animate-pulse bg-[rgb(var(--muted))]" aria-hidden="true" />
    </article>
  );
}

function TypingIndicator({ label }: { label?: string }) {
  return (
    <div aria-label="Assistant" className="mr-auto flex w-full max-w-full items-center gap-2 py-1">
      <span className="flex items-center gap-2 text-sm text-[rgb(var(--muted))]">
        <span className="flex items-center gap-1" aria-label={label || "Generating a reply"}>
          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[rgb(var(--muted))]" />
          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[rgb(var(--muted))]" style={{ animationDelay: "150ms" }} />
          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[rgb(var(--muted))]" style={{ animationDelay: "300ms" }} />
        </span>
        {label || "Generating…"}
      </span>
    </div>
  );
}
