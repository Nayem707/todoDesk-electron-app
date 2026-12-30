import type { FormEvent, RefObject } from "react";
import { ArrowUp, BookOpen, Code2, FileText, ImagePlus, Languages, Lightbulb, ListChecks, MessageSquare, PenLine, Plus, Sparkles, WandSparkles, X, type LucideIcon } from "lucide-react";
import { FilterDropdown } from "../../../components/ui/FilterDropdown";
import { cn } from "../../../utils/cn";
import { AUTO_MODEL, type AiMode, type AiStatus } from "../types/ai";
import { IMAGE_ACCEPT, navState, resizeDraft, type PendingImage } from "../utils/assistantUi";
import { AiStatusButton } from "./AiStatusButton";

const MODE_ICONS: Record<AiMode, LucideIcon> = {
  assistant: MessageSquare,
  coding: Code2,
  summarization: FileText,
  translation: Languages,
  image: ImagePlus,
  writing: PenLine,
  planning: ListChecks,
  brainstorming: Lightbulb,
  learning: BookOpen,
};

const PLACEHOLDERS: Partial<Record<AiMode, string>> = {
  image: "Describe the image you want…",
  writing: "What should I write or improve?",
  planning: "What do you want to plan?",
  brainstorming: "What do you need ideas for?",
  learning: "What do you want to learn?",
};

export function Composer({
  draft,
  sending,
  pendingImage,
  dragOver,
  mode,
  modes,
  status,
  visionStatus,
  checking,
  activeStatus,
  modelOptions,
  selectedModelId,
  autoPicked,
  inputRef,
  fileInputRef,
  onDraft,
  onSend,
  onMode,
  onAttach,
  onRemoveImage,
  onDragOver,
  onRefresh,
  onModel,
}: {
  draft: string;
  sending: boolean;
  pendingImage: PendingImage | null;
  dragOver: boolean;
  mode: AiMode;
  modes: { id: AiMode; label: string }[];
  status: AiStatus | null;
  visionStatus: AiStatus | null;
  checking: boolean;
  activeStatus: AiStatus | null;
  modelOptions: { id: string; label: string; provider: string }[];
  selectedModelId: string;
  autoPicked: string;
  inputRef: RefObject<HTMLTextAreaElement | null>;
  fileInputRef: RefObject<HTMLInputElement | null>;
  onDraft: (value: string) => void;
  onSend: () => void;
  onMode: (mode: AiMode) => void;
  onAttach: (file: File | null | undefined) => void;
  onRemoveImage: () => void;
  onDragOver: (over: boolean) => void;
  onRefresh: () => void;
  onModel: (id: string) => void;
}) {
  const visionName = visionStatus?.model || "the image model";
  const imaging = mode === "image";

  return (
    <form
      className="shrink-0 px-4 pb-3 pt-1 sm:px-6"
      onSubmit={(event: FormEvent) => {
        event.preventDefault();
        onSend();
      }}
      onDragEnter={(event) => {
        event.preventDefault();
        event.stopPropagation();
        if (!sending && !imaging) {
          onDragOver(true);
        }
      }}
      onDragOver={(event) => {
        event.preventDefault();
        event.stopPropagation();
      }}
      onDragLeave={(event) => {
        event.preventDefault();
        event.stopPropagation();
        onDragOver(false);
      }}
      onDrop={(event) => {
        event.preventDefault();
        event.stopPropagation();
        onDragOver(false);
        onAttach(event.dataTransfer.files?.[0]);
      }}
    >
      <input
        ref={fileInputRef}
        type="file"
        accept={IMAGE_ACCEPT}
        className="hidden"
        onChange={(event) => {
          onAttach(event.target.files?.[0]);
          event.target.value = "";
        }}
      />

      <div className="mx-auto w-full max-w-3xl">
        {pendingImage && (
          <div className="mb-2 flex items-start gap-3 rounded-2xl bg-[rgb(var(--surface))] p-2.5">
            <img src={pendingImage.previewUrl} alt={pendingImage.name} className="h-16 w-16 rounded-xl object-cover" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{pendingImage.name}</p>
              <p className="mt-0.5 text-xs text-[rgb(var(--muted))]">Ready to analyze with {visionName}</p>
            </div>
            <button
              type="button"
              onClick={onRemoveImage}
              disabled={sending}
              className="rounded-md p-1.5 text-[rgb(var(--muted))] hover:text-[rgb(var(--danger))] disabled:opacity-40"
              aria-label="Remove image"
              title="Remove image"
            >
              <X size={15} />
            </button>
          </div>
        )}

        <div
          className={cn(
            "rounded-[22px] border bg-[rgb(var(--surface))] px-3 py-2.5",
            dragOver ? "border-[rgb(var(--accent))] ring-2 ring-[rgb(var(--accent))]/30" : "border-[rgb(var(--border))]",
          )}
        >
          <textarea
            ref={inputRef}
            value={draft}
            onChange={(event) => {
              onDraft(event.target.value);
              requestAnimationFrame(() => resizeDraft(inputRef.current));
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey) {
                event.preventDefault();
                onSend();
              }
            }}
            rows={1}
            disabled={sending}
            placeholder={
              pendingImage
                ? `Add an instruction for ${visionName}, or send to extract all text…`
                : (PLACEHOLDERS[mode] ?? "Reply to the assistant")
            }
            aria-label="Message"
            className="todo-scroll min-h-[28px] w-full resize-none overflow-hidden bg-transparent px-1 text-[15px] leading-6 text-[rgb(var(--text))] outline-none placeholder:text-[rgb(var(--muted))] disabled:opacity-60"
          />

          <div className="mt-1 flex items-center gap-2">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={sending || imaging}
              className="inline-flex h-8 w-8 items-center justify-center rounded-full text-[rgb(var(--muted))] hover:bg-black/5 hover:text-[rgb(var(--text))] disabled:opacity-40 dark:hover:bg-white/10"
              title={imaging ? "Image Generation works from text only" : "Attach Image"}
              aria-label="Attach Image"
            >
              <Plus size={18} strokeWidth={1.75} />
            </button>
            {modes.length > 1 || mode !== "assistant" ? (
              <FilterDropdown
                items={(modes.length ? modes : [{ id: "assistant" as AiMode, label: "General Assistant" }]).map((item) => ({
                  id: item.id,
                  label: item.label,
                  icon: MODE_ICONS[item.id],
                }))}
                value={mode}
                onChange={onMode}
                ariaLabel="Assistant mode"
                disabled={sending}
                className="h-8 w-auto rounded-full border-0 bg-transparent px-2 py-0 text-[13px]"
              />
            ) : null}
            <div className="ml-auto flex shrink-0 items-center gap-1.5">
              {modelOptions.length > 0 ? (
                <FilterDropdown
                  items={[
                    { id: AUTO_MODEL, label: "Auto", icon: WandSparkles },
                    ...modelOptions.map((item) => ({ id: item.id, label: item.label, icon: Sparkles, group: item.provider })),
                  ]}
                  value={selectedModelId || modelOptions[0]!.id}
                  triggerLabel={selectedModelId === AUTO_MODEL && autoPicked ? `Auto · ${autoPicked}` : undefined}
                  onChange={onModel}
                  ariaLabel="Model"
                  disabled={sending}
                  className="h-8 w-auto max-w-[12rem] rounded-full border-0 bg-transparent px-2 py-0 text-[13px]"
                />
              ) : (
                <AiStatusButton
                  state={navState(checking, activeStatus)}
                  model={activeStatus?.model ?? status?.model ?? ""}
                  provider={activeStatus?.provider}
                  detail={activeStatus?.message}
                  onRefresh={onRefresh}
                />
              )}
              <button
                type="submit"
                disabled={sending || (!draft.trim() && !pendingImage)}
                className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-[rgb(var(--accent))] text-[rgb(var(--accent-foreground))] disabled:cursor-not-allowed disabled:opacity-40"
                title="Send"
                aria-label="Send"
              >
                <ArrowUp size={16} strokeWidth={2.25} />
              </button>
            </div>
          </div>
        </div>
        <p className="mt-2 text-center text-[11px] text-[rgb(var(--muted))]">
          {imaging && !checking && !modelOptions.length && status?.message ? status.message : "The assistant can make mistakes."}
        </p>
      </div>
    </form>
  );
}
