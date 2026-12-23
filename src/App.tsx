import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { toast, Toaster } from "sonner";
import { AppShell } from "./layouts/AppShell";
import { todoNav } from "./pages/todo/store/todoNav";
import { TodoModal } from "./pages/todo/components/TodoModal";
import { ConfirmDialog } from "./components/ui/ConfirmDialog";
import { useKeyboardShortcuts } from "./hooks/useKeyboardShortcuts";
import { SettingsProvider, useSettings } from "./pages/settings/store/SettingsProvider";
import { ClipboardProvider } from "./pages/clipboard/store/ClipboardProvider";
import { TodoProvider, useTodos } from "./pages/todo/store/TodoProvider";
import { applyTodoSession } from "./pages/todo/store/applySession";
import {
  enableSessionPersistence,
  isValidView,
  loadAppSession,
  patchAppSession,
  patchScroll,
} from "./session/sessionClient";
import type { AppView } from "./types/app";
import type { Todo, TodoInput } from "./pages/todo/types/todo";

const TodoPage = lazy(() =>
  import("./pages/todo/TodoPage").then((module) => ({ default: module.TodoPage }))
);
const ClipboardPage = lazy(() =>
  import("./pages/clipboard/ClipboardPage").then((module) => ({ default: module.ClipboardPage }))
);
const MarkdownPage = lazy(() =>
  import("./pages/markdown/MarkdownPage").then((module) => ({ default: module.MarkdownPage }))
);
const AssistantPage = lazy(() =>
  import("./pages/assistant/AssistantPage").then((module) => ({ default: module.AssistantPage }))
);
const WebAnalyzePage = lazy(() =>
  import("./pages/webanalize/analize/WebAnalyzePage").then((module) => ({ default: module.WebAnalyzePage }))
);
const QuizPage = lazy(() =>
  import("./pages/quiz/QuizPage").then((module) => ({ default: module.QuizPage }))
);
const ScannerPage = lazy(() =>
  import("./pages/scanner/ScannerPage").then((module) => ({ default: module.ScannerPage }))
);
const BackgroundRemoverPage = lazy(() =>
  import("./pages/bgremover/BackgroundRemoverPage").then((module) => ({
    default: module.BackgroundRemoverPage,
  }))
);
const SettingsPage = lazy(() =>
  import("./pages/settings/SettingsPage").then((module) => ({ default: module.SettingsPage }))
);

function PageFallback() {
  return (
    <div className="flex h-full items-center justify-center p-6">
      <div className="h-8 w-8 animate-pulse rounded-full bg-black/10 dark:bg-white/10" />
    </div>
  );
}

function AppFrame() {
  const { resolvedTheme, settings } = useSettings();
  const { createTodo, updateTodo, deleteTodo } = useTodos();
  const [view, setViewState] = useState<AppView>("todo");
  const [sessionReady, setSessionReady] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Todo | null>(null);
  const [pendingDelete, setPendingDelete] = useState<Todo | null>(null);
  const searchRef = useRef<HTMLInputElement | null>(null);
  const mainRef = useRef<HTMLElement | null>(null);
  const scrollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingScrollRef = useRef(0);

  const setView = useCallback((next: AppView) => {
    setViewState(next);
    patchAppSession({ view: next });
  }, []);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const session = await loadAppSession();
        if (cancelled) {
          return;
        }
        applyTodoSession(session);
        const [
          { restoreClipboardSession },
          { restoreMarkdownSession },
          { restoreAssistantSession },
          { restoreWebAnalyzeTool },
          { restoreWebScannerSession },
          { restoreWebAuditSession },
          { restoreTracerouteSession },
          { restoreMalwareScannerSession },
          { restoreQuizSession },
          { restoreBgRemoveSession },
          { restoreSeoToolkitSession },
        ] = await Promise.all([
          import("./pages/clipboard/ClipboardPage"),
          import("./pages/markdown/MarkdownPage"),
          import("./pages/assistant/AssistantPage"),
          import("./pages/webanalize/analize/WebAnalyzePage"),
          import("./pages/webanalize/scanner/hooks/useWebScanner"),
          import("./pages/webanalize/audit/hooks/useWebAudit"),
          import("./pages/webanalize/traceroute/hooks/useTraceroute"),
          import("./pages/scanner/hooks/useScanner"),
          import("./pages/quiz/QuizPage"),
          import("./pages/bgremover/hooks/useBackgroundRemover"),
          import("./pages/webanalize/seotoolkit/hooks/useSeoToolkit"),
        ]);
        restoreClipboardSession(session.clipboard);
        restoreMarkdownSession(session.markdown);
        restoreAssistantSession(session.assistant);
        restoreWebAnalyzeTool(session.webAnalyze?.tool);
        restoreWebScannerSession(session.webScanner);
        restoreWebAuditSession(session.webAudit);
        restoreTracerouteSession(session.traceroute);
        restoreMalwareScannerSession(session.scanner);
        restoreQuizSession(session.quiz);
        restoreBgRemoveSession(session.bgRemove);
        restoreSeoToolkitSession(session.seoToolkit);

        const nextView = isValidView(session.view) ? session.view : "todo";
        setViewState(nextView);
        pendingScrollRef.current = Math.max(0, session.scroll?.[nextView] ?? 0);
        enableSessionPersistence();
        setSessionReady(true);
      } catch (error) {
        console.error("[session] restore failed", error);
        if (!cancelled) {
          enableSessionPersistence();
          setSessionReady(true);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!sessionReady) {
      return;
    }
    const el = mainRef.current;
    if (!el) {
      return;
    }
    const top = pendingScrollRef.current;
    if (top <= 0) {
      return;
    }
    const apply = () => {
      if (mainRef.current) {
        mainRef.current.scrollTop = top;
      }
    };
    requestAnimationFrame(() => requestAnimationFrame(apply));
  }, [sessionReady, view]);

  useEffect(() => {
    const el = mainRef.current;
    if (!el || !sessionReady) {
      return;
    }
    const onScroll = () => {
      if (scrollTimerRef.current) {
        clearTimeout(scrollTimerRef.current);
      }
      scrollTimerRef.current = setTimeout(() => {
        scrollTimerRef.current = null;
        patchScroll(view, el.scrollTop);
      }, 150);
    };
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      el.removeEventListener("scroll", onScroll);
      if (scrollTimerRef.current) {
        clearTimeout(scrollTimerRef.current);
      }
    };
  }, [sessionReady, view]);

  const openCreate = useCallback(() => {
    if (todoNav.screen !== "list" || !todoNav.listId) {
      toast.message("Open a task list to create a task.");
      return;
    }
    setEditing(null);
    setModalOpen(true);
  }, []);

  const openEdit = useCallback((todo: Todo) => {
    setEditing(todo);
    setModalOpen(true);
  }, []);

  const requestDelete = useCallback(
    (todo: Todo) => {
      if (settings.confirmBeforeDelete) {
        setPendingDelete(todo);
        return;
      }
      void deleteTodo(todo.id);
    },
    [deleteTodo, settings.confirmBeforeDelete]
  );

  useKeyboardShortcuts({
    onNew: () => {
      if (view === "todo") {
        openCreate();
      }
    },
    onSearch: () => searchRef.current?.focus(),
    onEscape: () => {
      setModalOpen(false);
      setPendingDelete(null);
    },
  });

  const page = useMemo(() => {
    if (view === "settings") {
      return <SettingsPage />;
    }
    if (view === "clipboard") {
      return <ClipboardPage searchRef={searchRef} />;
    }
    if (view === "markdown") {
      return <MarkdownPage />;
    }
    if (view === "assistant") {
      return <AssistantPage />;
    }
    if (view === "webAnalyze") {
      return <WebAnalyzePage />;
    }
    if (view === "quiz") {
      return <QuizPage />;
    }
    if (view === "scanner") {
      return <ScannerPage />;
    }
    if (view === "bgRemove") {
      return <BackgroundRemoverPage />;
    }
    return (
      <TodoPage
        searchRef={searchRef}
        onCreateTask={openCreate}
        onEditTask={openEdit}
        onDeleteTask={requestDelete}
      />
    );
  }, [openCreate, openEdit, requestDelete, view]);

  if (!sessionReady) {
    return <PageFallback />;
  }

  return (
    <>
      <AppShell view={view} onViewChange={setView} mainRef={mainRef}>
        <Suspense fallback={<PageFallback />}>{page}</Suspense>
      </AppShell>
      <TodoModal
        open={modalOpen}
        todo={editing}
        onClose={() => setModalOpen(false)}
        onSubmit={async (input: TodoInput) => {
          if (editing) {
            const result = await updateTodo(editing.id, input);
            if (result) {
              setModalOpen(false);
            }
            return;
          }
          if (!todoNav.listId) {
            toast.error("Open a task list to create a task.");
            return;
          }
          const result = await createTodo({ ...input, listId: todoNav.listId });
          if (result) {
            setModalOpen(false);
          }
        }}
      />
      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title="Delete task"
        description={`“${pendingDelete?.title ?? ""}” will be permanently removed.`}
        confirmLabel="Delete"
        danger
        onCancel={() => setPendingDelete(null)}
        onConfirm={async () => {
          if (pendingDelete) {
            await deleteTodo(pendingDelete.id);
            setPendingDelete(null);
          }
        }}
      />
      <Toaster
        theme={resolvedTheme}
        position="bottom-right"
        richColors
        closeButton
        toastOptions={{
          className: "font-sans",
        }}
      />
    </>
  );
}

export default function App() {
  return (
    <SettingsProvider>
      <TodoProvider>
        <ClipboardProvider>
          <AppFrame />
        </ClipboardProvider>
      </TodoProvider>
    </SettingsProvider>
  );
}
