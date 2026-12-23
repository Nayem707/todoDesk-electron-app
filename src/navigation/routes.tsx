import { lazy, type ReactNode, type RefObject } from "react";
import type { AppView } from "../types/app";
import type { Todo } from "../pages/todo/types/todo";
import { DEFAULT_VIEW, isAppView } from "./views";

const TodoPage = lazy(() =>
  import("../pages/todo/TodoPage").then((module) => ({ default: module.TodoPage }))
);
const ClipboardPage = lazy(() =>
  import("../pages/clipboard/ClipboardPage").then((module) => ({ default: module.ClipboardPage }))
);
const MarkdownPage = lazy(() =>
  import("../pages/markdown/MarkdownPage").then((module) => ({ default: module.MarkdownPage }))
);
const AssistantPage = lazy(() =>
  import("../pages/assistant/AssistantPage").then((module) => ({ default: module.AssistantPage }))
);
const WebAnalyzePage = lazy(() =>
  import("../pages/webanalize/analize/WebAnalyzePage").then((module) => ({
    default: module.WebAnalyzePage,
  }))
);
const QuizPage = lazy(() =>
  import("../pages/quiz/QuizPage").then((module) => ({ default: module.QuizPage }))
);
const ScannerPage = lazy(() =>
  import("../pages/scanner/ScannerPage").then((module) => ({ default: module.ScannerPage }))
);
const BackgroundRemoverPage = lazy(() =>
  import("../pages/bgremover/BackgroundRemoverPage").then((module) => ({
    default: module.BackgroundRemoverPage,
  }))
);
const SettingsPage = lazy(() =>
  import("../pages/settings/SettingsPage").then((module) => ({ default: module.SettingsPage }))
);

export interface RouteRenderContext {
  searchRef: RefObject<HTMLInputElement | null>;
  onCreateTask: () => void;
  onEditTask: (todo: Todo) => void;
  onDeleteTask: (todo: Todo) => void;
}

interface AppRoute {
  id: AppView;
  render: (context: RouteRenderContext) => ReactNode;
}

/** Feature routes. A new module adds one entry; App stays unchanged. */
export const APP_ROUTES: AppRoute[] = [
  {
    id: "todo",
    render: ({ searchRef, onCreateTask, onEditTask, onDeleteTask }) => (
      <TodoPage
        searchRef={searchRef}
        onCreateTask={onCreateTask}
        onEditTask={onEditTask}
        onDeleteTask={onDeleteTask}
      />
    ),
  },
  {
    id: "clipboard",
    render: ({ searchRef }) => <ClipboardPage searchRef={searchRef} />,
  },
  { id: "markdown", render: () => <MarkdownPage /> },
  { id: "assistant", render: () => <AssistantPage /> },
  { id: "webAnalyze", render: () => <WebAnalyzePage /> },
  { id: "scanner", render: () => <ScannerPage /> },
  { id: "bgRemove", render: () => <BackgroundRemoverPage /> },
  { id: "quiz", render: () => <QuizPage /> },
  { id: "settings", render: () => <SettingsPage /> },
];

export function resolveAppView(value: unknown): AppView {
  return isAppView(value) ? value : DEFAULT_VIEW;
}

export function renderAppRoute(view: AppView, context: RouteRenderContext): ReactNode {
  const route =
    APP_ROUTES.find((item) => item.id === view) ??
    APP_ROUTES.find((item) => item.id === DEFAULT_VIEW);
  return route ? route.render(context) : null;
}
