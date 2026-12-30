import type {
  AiConversation,
  AiConversationBundle,
  AiImagePayload,
  AiMessage,
  AiMode,
  AiSendResult,
  AiSessionActivity,
  AiSessionStats,
  AiStatus,
  AiStreamEvent,
} from "../pages/assistant/types/ai";
import type {
  ClipboardChange,
  ClipboardItem,
  ClipboardItemSummary,
} from "../pages/clipboard/types/clipboard";
import type {
  MarkdownDocument,
  MarkdownDocumentSummary,
} from "../pages/markdown/types/markdown";
import type { IpcResult } from "./app";
import type { AppSettings } from "../pages/settings/types/settings";
import type { AiConfigAPI } from "../pages/settings/ai/types";
import type {
  DashboardStats,
  Project,
  ProjectActivity,
  ProjectInput,
  TaskList,
  TaskListInput,
  Todo,
  TodoInput,
} from "../pages/todo/types/todo";
import type {
  OllamaModel,
  PerformanceAnalysis,
  QuizActiveResponse,
  QuizAiConfig,
  QuizAiStatus,
  QuizAttempt,
  QuizConfigInput,
  QuizGenerateProgress,
  QuizGenerateResponse,
  QuizHistoryItem,
  QuizSaveAnswerResponse,
  QuizStartResponse,
  QuizStats,
  QuizSubmitReason,
  QuizSummary,
} from "../pages/quiz/types/quiz";
import type {
  EngineStatus,
  ExportReport,
  PickTargetsResult,
  QuarantineItem,
  ScanJob,
  ScanProgressEvent,
  ScanStartResult,
  ScanSummary,
} from "../pages/scanner/types/scanner";
import type { TraceProgressEvent, TraceRecord, TraceResponse, TraceSummary } from "../pages/webanalize/traceroute/types/traceroute";
import type { WebAudit, WebAuditProgressEvent, WebAuditResult, WebAuditSummary } from "../pages/webanalize/audit/types/webAudit";
import type { BgRemoveAPI } from "../pages/bgremover/types/bgRemove";
import type { SeoToolkitAPI } from "../pages/webanalize/seotoolkit/types/seoToolkit";
import type { AppSession, SessionPatch } from "./session";
import type {
  WebScan,
  WebScanExport,
  WebScanProgressEvent,
  WebScanResult,
  WebScanSummary,
} from "../pages/webanalize/scanner/types/webScanner";

export interface TodoAPI {
  getProjects: () => Promise<IpcResult<Project[]>>;
  getProject: (id: string) => Promise<IpcResult<Project>>;
  createProject: (input: ProjectInput) => Promise<IpcResult<Project>>;
  updateProject: (id: string, input: Partial<ProjectInput>) => Promise<IpcResult<Project>>;
  deleteProject: (id: string) => Promise<IpcResult<{ id: string }>>;
  getProjectActivities: (id: string) => Promise<IpcResult<ProjectActivity[]>>;
  getTaskLists: (projectId: string) => Promise<IpcResult<TaskList[]>>;
  getTaskList: (id: string) => Promise<IpcResult<TaskList>>;
  createTaskList: (
    projectId: string,
    input: TaskListInput
  ) => Promise<IpcResult<TaskList>>;
  updateTaskList: (
    id: string,
    input: Partial<TaskListInput>
  ) => Promise<IpcResult<TaskList>>;
  deleteTaskList: (id: string) => Promise<IpcResult<{ id: string }>>;
  getTodos: () => Promise<IpcResult<Todo[]>>;
  getTodosByList: (listId: string) => Promise<IpcResult<Todo[]>>;
  getTodo: (id: string) => Promise<IpcResult<Todo>>;
  createTodo: (todo: TodoInput) => Promise<IpcResult<Todo>>;
  updateTodo: (id: string, todo: Partial<TodoInput>) => Promise<IpcResult<Todo>>;
  deleteTodo: (id: string) => Promise<IpcResult<{ id: string }>>;
  toggleTodo: (id: string) => Promise<IpcResult<Todo>>;
  clearCompleted: () => Promise<IpcResult<{ cleared: boolean }>>;
  clearAll: () => Promise<IpcResult<{ cleared: boolean }>>;
  getStats: () => Promise<IpcResult<DashboardStats>>;
  getStatsByList: (listId: string) => Promise<IpcResult<DashboardStats>>;
}

export interface SettingsAPI {
  getSettings: () => Promise<IpcResult<AppSettings>>;
  updateSettings: (patch: Partial<AppSettings>) => Promise<IpcResult<AppSettings>>;
}

export interface SessionAPI {
  get: () => Promise<IpcResult<AppSession>>;
  patch: (patch: SessionPatch) => Promise<IpcResult<AppSession>>;
}

export interface ClipboardAPI {
  getItems: () => Promise<IpcResult<ClipboardItemSummary[]>>;
  searchItems: (query: string) => Promise<IpcResult<ClipboardItemSummary[]>>;
  getItem: (id: string) => Promise<IpcResult<ClipboardItem>>;
  copyAgain: (id: string) => Promise<IpcResult<ClipboardItemSummary>>;
  deleteItem: (id: string) => Promise<IpcResult<{ id: string }>>;
  togglePin: (id: string) => Promise<IpcResult<ClipboardItemSummary>>;
  onChanged: (callback: (change: ClipboardChange) => void) => () => void;
}

export interface MarkdownAPI {
  getDocuments: () => Promise<IpcResult<MarkdownDocumentSummary[]>>;
  getDocument: (id: string) => Promise<IpcResult<MarkdownDocument>>;
  saveDocument: (input: {
    id?: string | null;
    content: string;
  }) => Promise<IpcResult<MarkdownDocument>>;
  deleteDocument: (id: string) => Promise<IpcResult<{ id: string }>>;
}

export interface AiAPI {
  getStatus: (purpose?: AiMode, fresh?: boolean) => Promise<IpcResult<AiStatus>>;
  getVisionStatus: (fresh?: boolean) => Promise<IpcResult<AiStatus>>;
  getConversations: () => Promise<IpcResult<AiConversation[]>>;
  createConversation: () => Promise<IpcResult<AiConversation>>;
  getConversation: (id: string) => Promise<IpcResult<AiConversationBundle>>;
  getSessionStats: (id: string, purpose?: AiMode) => Promise<IpcResult<AiSessionStats>>;
  recordActivity: (
    id: string,
    entry: { activityType: "model_changed" | "mode_changed"; oldValue?: string; newValue: string }
  ) => Promise<IpcResult<AiSessionActivity | null>>;
  deleteConversation: (id: string) => Promise<IpcResult<{ id: string }>>;
  getDraft: () => Promise<IpcResult<string>>;
  saveDraft: (content: string) => Promise<IpcResult<string>>;
  sendMessage: (
    conversationId: string | null,
    content: string,
    purpose?: AiMode,
    auto?: boolean
  ) => Promise<IpcResult<AiSendResult>>;
  sendImageMessage: (
    conversationId: string | null,
    content: string,
    image: AiImagePayload,
    auto?: boolean
  ) => Promise<IpcResult<AiSendResult>>;
  retry: (conversationId: string, purpose?: AiMode, auto?: boolean) => Promise<IpcResult<AiSendResult>>;
  onStream: (callback: (event: AiStreamEvent) => void) => () => void;
}

export interface WebScannerAPI {
  start: (url: string, requestId: string) => Promise<IpcResult<WebScanResult>>;
  cancel: (requestId: string) => Promise<IpcResult<{ cancelled: boolean }>>;
  getHistory: () => Promise<IpcResult<WebScanSummary[]>>;
  getScan: (id: string) => Promise<IpcResult<WebScan>>;
  deleteScan: (id: string) => Promise<IpcResult<{ id: string }>>;
  exportReport: (
    id: string,
    format: "json" | "csv" | "txt"
  ) => Promise<IpcResult<WebScanExport>>;
  onProgress: (callback: (event: WebScanProgressEvent) => void) => () => void;
}

export interface WebAuditAPI {
  start: (url: string, requestId: string) => Promise<IpcResult<WebAuditResult>>;
  cancel: (requestId: string) => Promise<IpcResult<{ cancelled: boolean }>>;
  getHistory: () => Promise<IpcResult<WebAuditSummary[]>>;
  getAudit: (id: string) => Promise<IpcResult<WebAudit>>;
  deleteAudit: (id: string) => Promise<IpcResult<{ id: string }>>;
  onProgress: (callback: (event: WebAuditProgressEvent) => void) => () => void;
}

export interface TracerouteAPI {
  start: (target: string, requestId: string) => Promise<IpcResult<TraceResponse>>;
  cancel: (requestId: string) => Promise<IpcResult<{ cancelled: boolean }>>;
  getHistory: () => Promise<IpcResult<TraceSummary[]>>;
  getTrace: (id: string) => Promise<IpcResult<TraceRecord>>;
  deleteTrace: (id: string) => Promise<IpcResult<{ id: string }>>;
  onProgress: (callback: (event: TraceProgressEvent) => void) => () => void;
}

export interface QuizAiAPI {
  getConfig: () => Promise<IpcResult<QuizAiConfig>>;
  saveConfig: (patch: Partial<QuizAiConfig>) => Promise<IpcResult<QuizAiConfig>>;
  getModels: (baseUrl?: string) => Promise<IpcResult<OllamaModel[]>>;
  checkConnection: (input?: Partial<QuizAiConfig>) => Promise<IpcResult<QuizAiStatus>>;
  analyzePerformance: (attemptId: string, force?: boolean) => Promise<IpcResult<PerformanceAnalysis>>;
}

export interface QuizAPI {
  generate: (config: QuizConfigInput, requestId: string) => Promise<IpcResult<QuizGenerateResponse>>;
  cancelGenerate: (requestId: string) => Promise<IpcResult<{ cancelled: boolean }>>;
  onGenerateProgress: (callback: (event: QuizGenerateProgress) => void) => () => void;
  list: () => Promise<IpcResult<QuizSummary[]>>;
  deleteQuiz: (quizId: string) => Promise<IpcResult<{ id: string }>>;
  start: (quizId: string, options?: { replaceActive?: boolean }) => Promise<IpcResult<QuizStartResponse>>;
  getActive: () => Promise<IpcResult<QuizActiveResponse>>;
  getById: (attemptId: string) => Promise<IpcResult<QuizAttempt>>;
  saveAnswer: (
    attemptId: string,
    questionId: string,
    input: { selected?: string[]; marked?: boolean }
  ) => Promise<IpcResult<QuizSaveAnswerResponse>>;
  navigate: (attemptId: string, toIndex: number) => Promise<IpcResult<QuizAttempt>>;
  advance: (attemptId: string, fromIndex: number, reason: QuizSubmitReason) => Promise<IpcResult<QuizAttempt>>;
  submit: (attemptId: string, reason: QuizSubmitReason) => Promise<IpcResult<QuizAttempt>>;
  pause: (attemptId: string) => Promise<IpcResult<{ paused: boolean }>>;
  resume: (attemptId: string) => Promise<IpcResult<QuizAttempt>>;
  discard: (attemptId: string) => Promise<IpcResult<{ id: string }>>;
  deleteAttempt: (attemptId: string) => Promise<IpcResult<{ id: string }>>;
  history: () => Promise<IpcResult<QuizHistoryItem[]>>;
  stats: () => Promise<IpcResult<QuizStats>>;
  ai: QuizAiAPI;
}

export interface ScannerAPI {
  getEngineStatus: () => Promise<IpcResult<EngineStatus>>;
  pickTargets: (mode: "files" | "directory") => Promise<IpcResult<PickTargetsResult>>;
  start: (paths: string[], requestId: string) => Promise<IpcResult<ScanStartResult>>;
  cancel: (requestId: string) => Promise<IpcResult<{ cancelled: boolean }>>;
  list: () => Promise<IpcResult<ScanSummary[]>>;
  get: (id: string) => Promise<IpcResult<ScanJob>>;
  deleteScan: (id: string) => Promise<IpcResult<{ id: string }>>;
  exportReport: (id: string) => Promise<IpcResult<ExportReport>>;
  listQuarantine: () => Promise<IpcResult<QuarantineItem[]>>;
  quarantine: (input: {
    filePath: string;
    scanId?: string | null;
    detections?: unknown[];
    verdict?: string;
    severity?: string | null;
    sha256?: string | null;
  }) => Promise<IpcResult<QuarantineItem>>;
  restoreQuarantine: (id: string) => Promise<IpcResult<{ id: string; restoredPath: string }>>;
  deleteQuarantine: (id: string) => Promise<IpcResult<{ id: string }>>;
  onProgress: (callback: (event: ScanProgressEvent) => void) => () => void;
}

export interface WindowAPI {
  minimize: () => void;
  maximize: () => void;
  close: () => void;
  isMaximized: () => Promise<boolean>;
  onMaximizedChange: (callback: (value: boolean) => void) => () => void;
}

declare global {
  interface Window {
    todoAPI: TodoAPI;
    settingsAPI: SettingsAPI;
    sessionAPI: SessionAPI;
    clipboardAPI: ClipboardAPI;
    markdownAPI: MarkdownAPI;
    aiAPI: AiAPI;
    aiConfigAPI: AiConfigAPI;
    webScannerAPI: WebScannerAPI;
    webAuditAPI: WebAuditAPI;
    seoToolkitAPI: SeoToolkitAPI;
    tracerouteAPI: TracerouteAPI;
    quizAPI: QuizAPI;
    scannerAPI: ScannerAPI;
    bgRemoveAPI: BgRemoveAPI;
    windowAPI: WindowAPI;
  }
}

export {};
