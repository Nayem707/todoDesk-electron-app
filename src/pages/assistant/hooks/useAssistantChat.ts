import { useCallback, useEffect, useRef, useState } from "react";
import { patchAppSession } from "../../../session/sessionClient";
import { getErrorMessage } from "../../../utils/errors";
import {
  autoModel,
  cachedDraft,
  preferredConversationId,
  setAutoModel,
  setCachedDraft,
  setPreferredConversationId,
} from "../session";
import { aiConfigService } from "../../settings/ai/aiConfigService";
import { isUsable, supports } from "../../settings/ai/ui";
import { aiService } from "../services/aiService";
import { AUTO_MODEL, type AiConversation, type AiMessage, type AiMode, type AiSendResult, type AiStatus, type AiStreamEvent } from "../types/ai";
import { offlineStatus, readImage, resizeDraft, sameStatus, type PendingImage } from "../utils/assistantUi";

const DRAFT_SAVE_DELAY_MS = 250;
const STATUS_POLL_MS = 8_000;
const DEFAULT_IMAGE_PROMPT = "Extract all text from this image.";
const EMPTY_MODES: { id: AiMode; label: string }[] = [];

export function useAssistantChat() {
  const [conversations, setConversations] = useState<AiConversation[]>([]);
  const [activeId, setActiveIdState] = useState<string | null>(null);
  const [messages, setMessages] = useState<AiMessage[]>([]);
  const [draft, setDraft] = useState(() => cachedDraft ?? "");
  const [sending, setSending] = useState(false);
  const [streamText, setStreamText] = useState<string | null>(null);
  const [streamNotice, setStreamNotice] = useState("");
  const [loadingList, setLoadingList] = useState(true);
  const [loadingChat, setLoadingChat] = useState(false);
  const [status, setStatus] = useState<AiStatus | null>(null);
  const [visionStatus, setVisionStatus] = useState<AiStatus | null>(null);
  const [mode, setMode] = useState<AiMode>("assistant");
  const [checking, setChecking] = useState(true);
  const [error, setError] = useState("");
  const [generationFailed, setGenerationFailedState] = useState(false);
  const generationFailedRef = useRef(false);
  const [pendingImage, setPendingImage] = useState<PendingImage | null>(null);
  const [analyzingImage, setAnalyzingImage] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [modelOptions, setModelOptions] = useState<{ id: string; label: string; provider: string }[]>([]);
  const [selectedModelId, setSelectedModelId] = useState("");
  const [autoPicked, setAutoPicked] = useState("");

  const modeRef = useRef<AiMode>("assistant");
  const listRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const streamRequestIdRef = useRef<string | null>(null);
  const streamPerfRef = useRef<{ requestId: string; startedAt: number; firstChunkAt: number | null; chunkCount: number } | null>(null);
  const draftSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const draftHydratedRef = useRef(cachedDraft !== null);
  const pendingStreamRef = useRef<string | null>(null);
  const streamFrameRef = useRef<number | null>(null);

  const setGenerationFailed = (failed: boolean) => {
    generationFailedRef.current = failed;
    setGenerationFailedState(failed);
  };

  const cancelStreamFrame = () => {
    if (streamFrameRef.current !== null) {
      cancelAnimationFrame(streamFrameRef.current);
      streamFrameRef.current = null;
    }
    pendingStreamRef.current = null;
  };

  const flushStream = () => {
    if (streamFrameRef.current !== null) {
      cancelAnimationFrame(streamFrameRef.current);
      streamFrameRef.current = null;
    }
    if (pendingStreamRef.current !== null) {
      setStreamText(pendingStreamRef.current);
      pendingStreamRef.current = null;
    }
  };

  const setActiveId = (id: string | null) => {
    if (id !== preferredConversationId) {
      setAutoPicked("");
    }
    setPreferredConversationId(id);
    setActiveIdState(id);
    patchAppSession({ assistant: { conversationId: id } });
  };

  const persistDraft = (value: string, immediate = false) => {
    setCachedDraft(value);
    if (draftSaveTimerRef.current) {
      clearTimeout(draftSaveTimerRef.current);
      draftSaveTimerRef.current = null;
    }
    const write = () => {
      draftSaveTimerRef.current = null;
      void aiService.saveDraft(value).catch((saveError) => {
        console.error("[ai] draft save failed", saveError);
      });
    };
    if (immediate) {
      write();
      return;
    }
    draftSaveTimerRef.current = setTimeout(write, DRAFT_SAVE_DELAY_MS);
  };

  const updateDraft = useCallback((value: string) => {
    setDraft(value);
    persistDraft(value);
  }, []);

  const clearDraft = () => {
    setDraft("");
    persistDraft("", true);
  };

  const attachImageFile = useCallback(async (file: File | null | undefined) => {
    if (!file || sending || modeRef.current === "image") {
      return;
    }
    try {
      setPendingImage(await readImage(file));
      setError("");
      inputRef.current?.focus();
    } catch (attachError) {
      setError(getErrorMessage(attachError, "Could not attach image."));
    }
  }, [sending]);

  const loadModels = useCallback(async () => {
    try {
      const config = await aiConfigService.get();
      const purposeId = pendingImage || analyzingImage ? "vision" : modeRef.current;
      const purpose = config.purposes.find((item) => item.id === purposeId);
      if (!purpose || purposeId !== (pendingImage || analyzingImage ? "vision" : modeRef.current)) {
        return;
      }
      const options = config.providers.flatMap((provider) =>
        config.models
          .filter((model) => model.providerId === provider.id && isUsable(config, model) && supports(purpose, model))
          .map((model) => ({ id: model.id, label: model.displayName, provider: provider.name }))
      );
      const assigned = purpose.assignment.primaryModelId ?? "";
      setModelOptions(options);
      setSelectedModelId(autoModel ? AUTO_MODEL : options.some((item) => item.id === assigned) ? assigned : "");
    } catch (loadError) {
      console.error("[ai] model list failed", loadError);
    }
  }, [analyzingImage, pendingImage]);

  const refreshStatus = useCallback(async (fresh = false) => {
    setChecking(true);
    const requested = modeRef.current;
    try {
      const [chatStatus, vision] = await Promise.all([aiService.status(requested, fresh), aiService.visionStatus(fresh)]);
      if (requested !== modeRef.current) {
        return;
      }
      setStatus((current) => (sameStatus(current, chatStatus) ? current : chatStatus));
      setVisionStatus((current) => (sameStatus(current, vision) ? current : vision));
      if (chatStatus.available && chatStatus.modelReady && !generationFailedRef.current) {
        setError("");
      }
    } catch (loadError) {
      const failed = offlineStatus(getErrorMessage(loadError, "Could not check the AI model."));
      setStatus((current) => (sameStatus(current, failed) ? current : failed));
      setVisionStatus((current) => (sameStatus(current, failed) ? current : failed));
    } finally {
      setChecking(false);
    }
  }, []);

  const selectModel = useCallback(async (id: string) => {
    if (!id || sending) {
      return;
    }
    const purposeId = pendingImage || analyzingImage ? "vision" : modeRef.current;
    const labelOf = (value: string) =>
      value === AUTO_MODEL ? "Auto" : (modelOptions.find((item) => item.id === value)?.label ?? "");
    const previous = labelOf(selectedModelId);
    const next = labelOf(id);
    setSelectedModelId(id);
    try {
      if (id !== AUTO_MODEL) {
        await aiConfigService.saveAssignment(purposeId, { primaryModelId: id, enabled: true });
      }
      setAutoModel(id === AUTO_MODEL);
      setAutoPicked("");
      patchAppSession({ assistant: { autoModel } });
      if (activeId && next && previous !== next) {
        await aiService.recordActivity(activeId, { activityType: "model_changed", oldValue: previous, newValue: next });
      }
      await refreshStatus(true);
      await loadModels();
    } catch (saveError) {
      setError(getErrorMessage(saveError, "Could not change the model."));
      await loadModels();
    }
  }, [activeId, analyzingImage, loadModels, modelOptions, pendingImage, refreshStatus, selectedModelId, sending]);

  useEffect(() => {
    void loadModels();
  }, [loadModels, mode]);

  const refreshConversations = async () => {
    try {
      const next = await aiService.getConversations();
      setConversations(next);
      return next;
    } catch (loadError) {
      setError(getErrorMessage(loadError, "Could not load conversations."));
      return [] as AiConversation[];
    } finally {
      setLoadingList(false);
    }
  };

  const handleStreamEvent = (event: AiStreamEvent) => {
    if (event.phase === "ready") {
      streamRequestIdRef.current = event.requestId;
      streamPerfRef.current = { requestId: event.requestId, startedAt: performance.now(), firstChunkAt: null, chunkCount: 0 };
      console.log("[ai:perf:ui] Stream ready", event.requestId);
      setAnalyzingImage(Boolean(event.analyzing));
      setActiveId(event.conversationId);
      if (event.messages) {
        setMessages(event.messages);
      }
      cancelStreamFrame();
      setStreamText("");
      setStreamNotice("");
      return;
    }
    if (streamRequestIdRef.current && event.requestId !== streamRequestIdRef.current) {
      return;
    }
    if (event.phase === "status") {
      setStreamNotice(event.notice || "Retrying…");
      return;
    }
    if (event.phase === "chunk") {
      if (event.content) {
        setStreamNotice("");
      }
      const perf = streamPerfRef.current;
      if (perf && perf.requestId === event.requestId) {
        perf.chunkCount += 1;
        if (perf.firstChunkAt === null) {
          perf.firstChunkAt = performance.now();
          console.log(`[ai:perf:ui] First chunk painted: ${(perf.firstChunkAt - perf.startedAt).toFixed(0)} ms`);
        }
      }
      pendingStreamRef.current = event.content ?? "";
      if (streamFrameRef.current === null) {
        streamFrameRef.current = requestAnimationFrame(() => {
          streamFrameRef.current = null;
          if (pendingStreamRef.current !== null) {
            setStreamText(pendingStreamRef.current);
            pendingStreamRef.current = null;
          }
        });
      }
      return;
    }
    if (event.phase === "done") {
      flushStream();
      const perf = streamPerfRef.current;
      if (perf && perf.requestId === event.requestId) {
        console.log("[ai:perf:ui] Stream done", {
          chunks: perf.chunkCount,
          totalMs: Number((performance.now() - perf.startedAt).toFixed(0)),
        });
      }
      if (event.messages) {
        setMessages(event.messages);
      }
      setStreamText(null);
      setStreamNotice("");
      setAnalyzingImage(false);
      return;
    }
    if (event.phase === "error") {
      cancelStreamFrame();
      if (event.messages) {
        setMessages(event.messages);
      }
      setStreamText(null);
      setStreamNotice("");
      setAnalyzingImage(false);
      setGenerationFailed(true);
      setError(event.error || "The AI request failed. Try again.");
    }
  };

  const applySendResult = (result: AiSendResult) => {
    if (result.conversation?.id) {
      setActiveId(result.conversation.id);
    } else if (result.conversationId) {
      setActiveId(result.conversationId);
    }
    if (result.messages) {
      setMessages(result.messages);
    }
    cancelStreamFrame();
    setStreamText(null);
    setStreamNotice("");
    setAnalyzingImage(false);
    if (result.failed) {
      setGenerationFailed(true);
      setError(result.error || "The AI request failed. Try again.");
      void refreshStatus();
      return false;
    }
    setGenerationFailed(false);
    setError("");
    if (autoModel) {
      setAutoPicked(result.model ?? "");
    }
    return true;
  };

  const openConversation = useCallback(async (id: string) => {
    if (sending) {
      return;
    }
    setLoadingChat(true);
    setError("");
    setGenerationFailed(false);
    setStreamText(null);
    try {
      const bundle = await aiService.getConversation(id);
      setActiveId(bundle.conversation.id);
      setMessages(bundle.messages);
    } catch (loadError) {
      setError(getErrorMessage(loadError, "Could not open conversation."));
    } finally {
      setLoadingChat(false);
    }
  }, [sending]);

  useEffect(() => {
    void (async () => {
      if (!draftHydratedRef.current) {
        try {
          const saved = await aiService.getDraft();
          setCachedDraft(saved);
          setDraft(saved);
        } catch (loadError) {
          console.error("[ai] draft load failed", loadError);
        } finally {
          draftHydratedRef.current = true;
          requestAnimationFrame(() => resizeDraft(inputRef.current));
        }
      } else if (cachedDraft !== null) {
        setDraft(cachedDraft);
        requestAnimationFrame(() => resizeDraft(inputRef.current));
      }

      await refreshStatus();
      const list = await refreshConversations();
      const preferred = preferredConversationId && list.find((item) => item.id === preferredConversationId);
      if (preferred) {
        await openConversation(preferred.id);
      } else if (list[0]) {
        setPreferredConversationId(null);
        await openConversation(list[0].id);
      } else {
        setPreferredConversationId(null);
      }
    })();

    return () => {
      if (streamFrameRef.current !== null) {
        cancelAnimationFrame(streamFrameRef.current);
      }
      if (draftSaveTimerRef.current) {
        clearTimeout(draftSaveTimerRef.current);
        draftSaveTimerRef.current = null;
        if (cachedDraft !== null) {
          void aiService.saveDraft(cachedDraft).catch(() => {
            /* ignore flush errors on unmount */
          });
        }
      }
    };
  }, []);

  useEffect(() => {
    let mounted = true;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const scheduleNext = () => {
      if (mounted) {
        timer = setTimeout(() => void poll(), STATUS_POLL_MS);
      }
    };

    const poll = async () => {
      const requested = modeRef.current;
      try {
        const [chatStatus, vision] = await Promise.all([aiService.status(requested), aiService.visionStatus()]);
        if (mounted && requested === modeRef.current) {
          setStatus((current) => (sameStatus(current, chatStatus) ? current : chatStatus));
          setVisionStatus((current) => (sameStatus(current, vision) ? current : vision));
          setChecking(false);
        }
      } catch {
        if (mounted) {
          const failed = offlineStatus("Could not check the AI model.");
          setStatus((current) => (sameStatus(current, failed) ? current : failed));
          setVisionStatus((current) => (sameStatus(current, failed) ? current : failed));
          setChecking(false);
        }
      } finally {
        scheduleNext();
      }
    };

    timer = setTimeout(() => void poll(), STATUS_POLL_MS);
    const onFocus = () => {
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
      void poll();
    };
    window.addEventListener("focus", onFocus);
    return () => {
      mounted = false;
      if (timer) {
        clearTimeout(timer);
      }
      window.removeEventListener("focus", onFocus);
    };
  }, []);

  useEffect(() => {
    const list = listRef.current;
    if (list) {
      list.scrollTop = list.scrollHeight;
    }
  }, [messages, sending, streamText, streamNotice]);

  useEffect(() => {
    resizeDraft(inputRef.current);
  }, [draft, sending]);

  const startNewChat = useCallback(async () => {
    if (sending) {
      return;
    }
    setError("");
    setGenerationFailed(false);
    setStreamText(null);
    try {
      const conversation = await aiService.createConversation();
      setActiveId(conversation.id);
      setMessages([]);
      await refreshConversations();
      inputRef.current?.focus();
    } catch (createError) {
      setError(getErrorMessage(createError, "Could not create a conversation."));
    }
  }, [sending]);

  const deleteActive = useCallback(async (id: string) => {
    if (sending) {
      return;
    }
    try {
      await aiService.deleteConversation(id);
      const remaining = await refreshConversations();
      if (activeId === id) {
        if (remaining[0]) {
          await openConversation(remaining[0].id);
        } else {
          setActiveId(null);
          setMessages([]);
          setGenerationFailed(false);
          setError("");
        }
      }
    } catch (deleteError) {
      setError(getErrorMessage(deleteError, "Could not delete conversation."));
    }
  }, [activeId, sending]);

  const runGeneration = async (action: () => Promise<AiSendResult>, options?: { analyzing?: boolean }) => {
    streamRequestIdRef.current = null;
    setSending(true);
    setAnalyzingImage(Boolean(options?.analyzing));
    setError("");
    setGenerationFailed(false);
    setStreamText("");
    setStreamNotice("");
    const stopListening = aiService.onStream(handleStreamEvent);
    try {
      const result = await action();
      const ok = applySendResult(result);
      await refreshConversations();
      return ok;
    } catch (runError) {
      cancelStreamFrame();
      setStreamText(null);
      setStreamNotice("");
      setGenerationFailed(true);
      setError(getErrorMessage(runError, "The AI request failed. Try again."));
      void refreshStatus();
      if (activeId) {
        try {
          const bundle = await aiService.getConversation(activeId);
          setMessages(bundle.messages);
        } catch {
          /* keep current bubbles */
        }
      }
      await refreshConversations();
      return false;
    } finally {
      stopListening();
      streamRequestIdRef.current = null;
      setSending(false);
      setStreamNotice("");
      setAnalyzingImage(false);
      inputRef.current?.focus();
    }
  };

  const send = useCallback(async () => {
    const content = draft.trim();
    const image = pendingImage;
    if (sending) {
      return;
    }
    if (!content && !image) {
      setError("Enter a message or attach an image before sending.");
      return;
    }
    if (image) {
      setDraft("");
      setMessages((current) => [
        ...current,
        { role: "user", content: content || DEFAULT_IMAGE_PROMPT, imageUrl: image.previewUrl },
      ]);
      setPendingImage(null);
      const ok = await runGeneration(
        () => aiService.sendImageMessage(activeId, content, { mimeType: image.mimeType, data: image.data, name: image.name }, autoModel),
        { analyzing: true },
      );
      if (ok) {
        clearDraft();
      } else {
        updateDraft(content);
      }
      return;
    }
    setDraft("");
    setMessages((current) => [...current, { role: "user", content }]);
    const ok = await runGeneration(() => aiService.sendMessage(activeId, content, mode, autoModel));
    if (ok) {
      clearDraft();
    } else {
      updateDraft(content);
    }
  }, [activeId, draft, mode, pendingImage, sending]);

  const retry = useCallback(async () => {
    if (!activeId || sending) {
      return;
    }
    await runGeneration(() => aiService.retry(activeId, mode, autoModel));
  }, [activeId, mode, sending]);

  const changeMode = useCallback((next: AiMode) => {
    const previous = modeRef.current;
    modeRef.current = next;
    setMode(next);
    setAutoPicked("");
    if (activeId && previous !== next) {
      void aiService.recordActivity(activeId, { activityType: "mode_changed", oldValue: previous, newValue: next }).catch((recordError) => {
        console.error("[ai] mode activity failed", recordError);
      });
    }
    if (next === "image") {
      setPendingImage(null);
      setModelOptions([]);
      // The status check can register a default image model.
      void refreshStatus().then(loadModels);
      return;
    }
    void refreshStatus();
    void loadModels();
  }, [activeId, loadModels, refreshStatus]);

  const activeConversation = conversations.find((item) => item.id === activeId) ?? null;
  const usingVision = Boolean(pendingImage || analyzingImage);
  const activeStatus = usingVision ? visionStatus : status;

  return {
    conversations,
    activeId,
    messages,
    draft,
    sending,
    streamText,
    streamNotice,
    loadingList,
    loadingChat,
    status,
    visionStatus,
    mode,
    checking,
    error,
    pendingImage,
    analyzingImage,
    dragOver,
    listRef,
    inputRef,
    fileInputRef,
    activeConversation,
    activeStatus,
    modes: status?.modes ?? EMPTY_MODES,
    modelOptions,
    selectedModelId,
    autoPicked,
    selectModel,
    canRetry: generationFailed && Boolean(activeId) && messages.at(-1)?.role === "user",
    showEmpty: messages.length === 0 && !sending && streamText === null,
    setDragOver,
    setPendingImage,
    updateDraft,
    attachImageFile,
    refreshStatus,
    openConversation,
    startNewChat,
    deleteActive,
    send,
    retry,
    changeMode,
  };
}
