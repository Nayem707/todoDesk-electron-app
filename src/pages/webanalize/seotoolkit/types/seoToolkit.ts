export type SeoToolkitMode = "sitemap" | "crawl";
export type SeoToolkitPane = "sitemap" | "crawl" | "history" | "gsc";
export type SeoIssueSeverity = "critical" | "warning" | "pass";

export interface SeoIssue {
  severity: SeoIssueSeverity;
  code: string;
  message: string;
  url?: string;
}

export interface SeoToolkitReport {
  kind: SeoToolkitMode | string;
  url: string;
  title: string;
  durationMs: number;
  overallScore: number | null;
  totals: { critical: number; warning: number; passed: number };
  issues: SeoIssue[];
  urls?: { loc: string; lastmod?: string; sitemap?: string }[];
  statuses?: { url: string; status: number | null; error: string | null; redirects?: string[] }[];
  sitemaps?: { url: string; status: number | null; kind: string; urlCount: number; nestedCount: number }[];
  pages?: {
    url: string;
    status: number | null;
    title: string;
    description: string;
    h1: string[];
    canonical: string;
    noindex: boolean;
    hreflang: { lang: string; href: string }[];
    redirects?: string[];
  }[];
}

export interface SeoToolkitRun {
  id: string;
  url: string;
  title: string;
  kind: string;
  status: "completed" | "failed";
  errorCode: string | null;
  errorMessage: string | null;
  overallScore: number | null;
  criticalCount: number;
  warningCount: number;
  createdAt: string;
  updatedAt: string;
  report: SeoToolkitReport | null;
  durationMs: number | null;
}

export type SeoToolkitSummary = Omit<SeoToolkitRun, "report" | "durationMs">;

export interface SeoToolkitProgressEvent {
  requestId: string;
  step: string;
  detail?: string;
  done?: number;
  total?: number;
}

export interface SeoToolkitStartInput {
  mode: SeoToolkitMode;
  url: string;
  options?: {
    maxDepth?: number;
    maxUrls?: number;
    concurrency?: number;
    timeoutMs?: number;
    checkStatus?: boolean;
    respectRobots?: boolean;
  };
}

export interface SeoToolkitResult {
  report: SeoToolkitRun | null;
  error: { code: string; message: string } | null;
}

export interface GscStatus {
  configured: boolean;
  connected: boolean;
  clientIdHint: string;
}

export interface GscSite {
  siteUrl: string;
  permissionLevel: string;
}

export interface SeoToolkitAPI {
  start: (input: SeoToolkitStartInput, requestId: string) => Promise<import("../../../../types/app").IpcResult<SeoToolkitResult>>;
  cancel: (requestId: string) => Promise<import("../../../../types/app").IpcResult<{ cancelled: boolean }>>;
  getHistory: () => Promise<import("../../../../types/app").IpcResult<SeoToolkitSummary[]>>;
  getReport: (id: string) => Promise<import("../../../../types/app").IpcResult<SeoToolkitRun>>;
  deleteReport: (id: string) => Promise<import("../../../../types/app").IpcResult<{ id: string }>>;
  exportReport: (
    id: string,
    format: "json" | "csv" | "pdf"
  ) => Promise<import("../../../../types/app").IpcResult<{ fileName: string; content: string; mime: string; binary?: boolean }>>;
  gscStatus: () => Promise<import("../../../../types/app").IpcResult<GscStatus>>;
  gscSaveConfig: (input: { clientId: string; clientSecret: string }) => Promise<import("../../../../types/app").IpcResult<GscStatus>>;
  gscConnect: () => Promise<import("../../../../types/app").IpcResult<GscStatus>>;
  gscDisconnect: () => Promise<import("../../../../types/app").IpcResult<GscStatus>>;
  gscSites: () => Promise<import("../../../../types/app").IpcResult<GscSite[]>>;
  gscSitemaps: (siteUrl: string) => Promise<import("../../../../types/app").IpcResult<unknown[]>>;
  gscSubmitSitemap: (siteUrl: string, feedpath: string) => Promise<import("../../../../types/app").IpcResult<{ ok: boolean }>>;
  gscDeleteSitemap: (siteUrl: string, feedpath: string) => Promise<import("../../../../types/app").IpcResult<{ ok: boolean }>>;
  gscInspect: (siteUrl: string, inspectionUrl: string) => Promise<import("../../../../types/app").IpcResult<unknown>>;
  gscAnalytics: (siteUrl: string, input?: object) => Promise<import("../../../../types/app").IpcResult<unknown>>;
  onProgress: (callback: (event: SeoToolkitProgressEvent) => void) => () => void;
}
