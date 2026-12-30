import { useCallback, useEffect, useState } from "react";
import { RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { AssistantHeader } from "./components/AssistantHeader";
import { ChatThread } from "./components/ChatThread";
import { Composer } from "./components/Composer";
import { ConversationList } from "./components/ConversationList";
import { SessionPanel } from "./components/SessionPanel";
import { useAssistantChat } from "./hooks/useAssistantChat";
import { useSessionStats } from "./hooks/useSessionStats";

export function AssistantPage() {
  const chat = useAssistantChat();
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [sessionOpen, setSessionOpen] = useState(false);
  const session = useSessionStats(
    chat.activeId,
    chat.mode,
    `${chat.messages.length}:${chat.sending ? 1 : 0}:${chat.selectedModelId}:${chat.mode}`,
    sessionOpen,
  );
  const toggleSidebar = useCallback(() => setSidebarOpen((open) => !open), []);
  const openSession = useCallback(() => setSessionOpen(true), []);
  const closeSession = useCallback(() => setSessionOpen(false), []);
  const refreshModel = useCallback(() => {
    void chat.refreshStatus(true);
  }, [chat.refreshStatus]);
  const clearImage = useCallback(() => chat.setPendingImage(null), [chat.setPendingImage]);

  useEffect(() => {
    if (chat.streamNotice) {
      toast.error(chat.streamNotice);
    }
  }, [chat.streamNotice]);

  useEffect(() => {
    if (chat.error) {
      toast.error(chat.error);
    }
  }, [chat.error]);

  return (
    <div className="flex h-[calc(100vh-40px)] min-h-0 overflow-hidden bg-[rgb(var(--bg))]">
      <ConversationList
        open={sidebarOpen}
        conversations={chat.conversations}
        activeId={chat.activeId}
        loading={chat.loadingList}
        sending={chat.sending}
        onNewChat={chat.startNewChat}
        onOpen={chat.openConversation}
        onDelete={chat.deleteActive}
      />

      <section className="flex min-w-0 flex-1 flex-col">
        <AssistantHeader
          title={chat.activeConversation?.title ?? "Assistant"}
          sending={chat.sending}
          analyzingImage={chat.analyzingImage}
          streamNotice={chat.streamNotice}
          sidebarOpen={sidebarOpen}
          onToggleSidebar={toggleSidebar}
          onOpenSession={openSession}
          onNewChat={chat.startNewChat}
        />

        {chat.error && (
          <div
            role="alert"
            className="flex shrink-0 flex-wrap items-start justify-between gap-3 border-b border-[rgb(var(--danger))]/30 bg-[rgb(var(--danger))]/10 px-4 py-3 text-sm text-[rgb(var(--danger))]"
          >
            <p className="whitespace-pre-line">{chat.error}</p>
            {chat.canRetry && (
              <button
                type="button"
                onClick={chat.retry}
                disabled={chat.sending}
                className="inline-flex shrink-0 items-center gap-2 rounded-lg border border-[rgb(var(--danger))]/40 px-3 py-1.5 text-sm hover:bg-[rgb(var(--danger))]/10 disabled:opacity-40"
              >
                <RotateCcw size={14} />
                Retry
              </button>
            )}
          </div>
        )}

        <ChatThread
          listRef={chat.listRef}
          loading={chat.loadingChat}
          empty={chat.showEmpty}
          messages={chat.messages}
          streamText={chat.streamText}
          streamNotice={chat.streamNotice}
          sending={chat.sending}
          analyzingImage={chat.analyzingImage}
          generatingImage={chat.mode === "image"}
          status={chat.status}
        />

        <Composer
          draft={chat.draft}
          sending={chat.sending}
          pendingImage={chat.pendingImage}
          dragOver={chat.dragOver}
          mode={chat.mode}
          modes={chat.modes}
          status={chat.status}
          visionStatus={chat.visionStatus}
          checking={chat.checking}
          activeStatus={chat.activeStatus}
          modelOptions={chat.modelOptions}
          selectedModelId={chat.selectedModelId}
          autoPicked={chat.autoPicked}
          onModel={chat.selectModel}
          onRefresh={refreshModel}
          inputRef={chat.inputRef}
          fileInputRef={chat.fileInputRef}
          onDraft={chat.updateDraft}
          onSend={chat.send}
          onMode={chat.changeMode}
          onAttach={chat.attachImageFile}
          onRemoveImage={clearImage}
          onDragOver={chat.setDragOver}
        />
      </section>
      <SessionPanel
        open={sessionOpen}
        stats={session.stats}
        loading={session.loading}
        error={session.error}
        sending={chat.sending}
        onClose={closeSession}
      />
    </div>
  );
}
