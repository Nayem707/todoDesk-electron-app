export type WebScanStep =
  | "resolving"
  | "fetching"
  | "tls"
  | "headers"
  | "dns"
  | "exposure"
  | "reputation"
  | "saving";

export type WebScanSeverity = "critical" | "high" | "medium" | "low" | "info";

export interface WebScanFinding {
  id: string;
  category: string;
  title: string;
  severity: WebScanSeverity;
  summary: string;
  evidence: string | null;
  recommendation: string | null;
}

export interface WebScanTechnology {
  name: string;
  category: string;
  confidence: "detected" | "inferred";
  evidence: string;
}

export interface WebScanReport {
  url: string;
  finalUrl: string;
  domain: string;
  available: boolean;
  httpStatus: number;
  https: boolean;
  durationMs: number;
  scannedAt: string;
  overallScore: number | null;
  severityCounts: Record<WebScanSeverity, number>;
  tls: {
    ok: boolean;
    authorized: boolean | null;
    protocol: string | null;
    certificate: {
      subject: string | null;
      issuer: string | null;
      validFrom: string | null;
      validTo: string | null;
      fingerprint256: string | null;
    } | null;
  };
  dns: Record<string, string[]>;
  technology: WebScanTechnology[];
  redirects: string[];
  findings: WebScanFinding[];
  disclaimer: string;
}

export interface WebScanSummary {
  id: string;
  url: string;
  finalUrl: string | null;
  domain: string;
  status: "completed" | "failed";
  errorCode: string | null;
  errorMessage: string | null;
  overallScore: number | null;
  criticalCount: number;
  highCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface WebScan extends WebScanSummary {
  report: WebScanReport | null;
  durationMs: number | null;
}

export interface WebScanError {
  code: string;
  message: string;
}

export interface WebScanResult {
  scan: WebScan | null;
  error: WebScanError | null;
}

export interface WebScanProgressEvent {
  requestId: string;
  step: WebScanStep;
}

export interface WebScanExport {
  fileName: string;
  content: string;
  mime: string;
}
