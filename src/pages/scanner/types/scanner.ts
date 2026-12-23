export type ScanVerdict = "clean" | "suspicious" | "threat";
export type ScanSeverity = "low" | "medium" | "high" | "critical";
export type ScanStep = "enumerating" | "scanning" | "saving";
export type ScanJobStatus = "completed" | "failed";

export interface ScannerDetection {
  engine: string;
  severity: ScanSeverity | string;
  confidence: number;
  classification: string;
  name: string;
  description: string;
  recommendation: string;
}

export interface ScanFileResult {
  path: string;
  name: string;
  extension: string | null;
  kind: string;
  size: number;
  sha256: string;
  doubleExtension?: boolean;
  detections: ScannerDetection[];
  verdict: ScanVerdict;
  severity: ScanSeverity | string | null;
}

export interface ScanReport {
  targets: string[];
  totalFiles: number;
  cleanCount: number;
  suspiciousCount: number;
  threatCount: number;
  durationMs: number;
  results: ScanFileResult[];
  exportedAt: string;
}

export interface ScanSummary {
  id: string;
  targetLabel: string;
  status: ScanJobStatus;
  errorCode: string | null;
  errorMessage: string | null;
  totalFiles: number;
  cleanCount: number;
  suspiciousCount: number;
  threatCount: number;
  durationMs: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface ScanJob extends ScanSummary {
  targets: string[];
  report: ScanReport | null;
}

export interface ScanError {
  code: string;
  message: string;
}

export interface ScanStartResult {
  scan: ScanJob | null;
  error: ScanError | null;
}

export interface ScanProgressEvent {
  requestId: string;
  step: ScanStep;
  current: string | null;
  scanned: number;
  total: number;
}

export interface QuarantineItem {
  id: string;
  scanId: string | null;
  originalPath: string;
  storedName: string;
  sha256: string | null;
  size: number | null;
  verdict: string;
  severity: string | null;
  detections: ScannerDetection[];
  quarantinedAt: string;
}

export interface AdapterStatus {
  id: string;
  available: boolean;
  binary?: string | null;
  message?: string;
}

export interface EngineStatus {
  adapters: AdapterStatus[];
}

export interface PickTargetsResult {
  cancelled: boolean;
  paths: string[];
}

export interface ExportReport {
  fileName: string;
  content: string;
}
