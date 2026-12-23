import { useCallback, useEffect, useRef, useState } from "react";
import { toast, Toaster } from "sonner";
import { AppShell } from "./layouts/AppShell";
import { AppRouter } from "./navigation/AppRouter";
import { PageFallback } from "./navigation/PageFallback";
import { resolveAppView } from "./navigation/routes";
import { todoNav } from "./pages/todo/store/todoNav";
import { TodoModal } from "./pages/todo/components/TodoModal";
import { ConfirmDialog } from "./components/ui/ConfirmDialog";
import { useKeyboardShortcuts } from "./hooks/useKeyboardShortcuts";
import { SettingsProvider, useSettings } from "./pages/settings/store/SettingsProvider";
import { ClipboardProvider } from "./pages/clipboard/store/ClipboardProvider";
import { TodoProvider, useTodos } from "./pages/todo/store/TodoProvider";
import {
  enableSessionPersistence,
  getCachedSession,
  loadAppSession,
  patchAppSession,
  patchScroll,
} from "./session/sessionClient";
import { restoreFeatureSessions } from "./session/restoreSession";
import { DEFAULT_VIEW } from "./navigation/views";
import type { AppView } from "./types/app";
import type { Todo, TodoInput } from "./pages/todo/types/todo";

function restoredView(session: { view?: unknown } | null): AppView {
  return session ? resolveAppView(session.view) : DEFAULT_VIEW;
}

function AppFrame() {
  const { resolvedTheme, settings } = useSettings();
  const { createTodo, updateTodo, deleteTodo } = useTodos();
  const cachedSession = getCachedSession();
  const [view, setViewState] = useState<AppView>(() => restoredView(cachedSession));
  const [sessionReady, setSessionReady] = useState(() => Boolean(cachedSession));
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Todo | null>(null);
  const [pendingDelete, setPendingDelete] = useState<Todo | null>(null);
  const searchRef = useRef<HTMLInputElement | null>(null);
  const mainRef = useRef<HTMLElement | null>(null);
  const scrollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingScrollRef = useRef(
    Math.max(0, cachedSession?.scroll?.[restoredView(cachedSession)] ?? 0)
  );

  const setView = useCallback((next: AppView) => {
    setViewState(next);
    patchAppSession({ view: next });
  }, []);

  useEffect(() => {
    if (cachedSession) {
      enableSessionPersistence();
      return;
    }

    let cancelled = false;
    void (async () => {
      try {
        const session = await loadAppSession();
        if (cancelled) {
          return;
        }
        restoreFeatureSessions(session);
        const nextView = resolveAppView(session.view);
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
  }, [cachedSession]);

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

  if (!sessionReady) {
    return <PageFallback />;
  }

  return (
    <>
      <AppShell view={view} onViewChange={setView} mainRef={mainRef}>
        <AppRouter
          view={view}
          searchRef={searchRef}
          onCreateTask={openCreate}
          onEditTask={openEdit}
          onDeleteTask={requestDelete}
        />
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
