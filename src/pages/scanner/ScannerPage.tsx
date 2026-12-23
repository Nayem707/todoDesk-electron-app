import { useMemo, useState } from "react";
import {
  FolderOpen,
  History,
  Loader2,
  OctagonAlert,
  ScanSearch,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { AnalysisErrorCard, errorTitle } from "../../components/ui/AnalysisErrorCard";
import { AnalysisHistoryList } from "../../components/ui/AnalysisHistoryList";
import { EmptyState } from "../../components/ui/EmptyState";
import { Tabs } from "../../components/ui/Tabs";
import { getMalwareScannerPane, setMalwareScannerPane, useScanner } from "./hooks/useScanner";
import type { ScanFileResult, ScanStep } from "./types/scanner";
import { cn } from "../../utils/cn";

type Pane = "scan" | "history" | "quarantine";

const SCAN_STEPS: { id: ScanStep; label: string }[] = [
  { id: "enumerating", label: "Finding files" },
  { id: "scanning", label: "Scanning files" },
  { id: "saving", label: "Saving report" },
];

const SCAN_ERROR_TITLES: Record<string, string> = {
  CANCELLED: "Scan stopped",
  BUSY: "Scan in progress",
  TOO_MANY_FILES: "Too many files",
  INVALID_PATH: "Invalid path",
};

function verdictTone(verdict: string) {
  if (verdict === "clean") {
    return "text-emerald-700 dark:text-emerald-300";
  }
  if (verdict === "suspicious") {
    return "text-amber-700 dark:text-amber-300";
  }
  return "text-rose-700 dark:text-rose-300";
}

function FileResultRow({
  file,
  onQuarantine,
}: {
  file: ScanFileResult;
  onQuarantine: (file: ScanFileResult) => void;
}) {
  return (
    <li className="rounded-xl border border-[rgb(var(--border))] bg-[rgb(var(--surface))] p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className={cn("text-sm font-semibold", verdictTone(file.verdict))}>
            {file.verdict.toUpperCase()} · {file.name}
          </p>
          <p className="mt-1 break-all text-xs text-[rgb(var(--muted))]">{file.path}</p>
          <p className="mt-1 font-mono text-[11px] text-[rgb(var(--muted))]">
            SHA-256 {file.sha256} · {(file.size / 1024).toFixed(1)} KB · {file.kind}
          </p>
        </div>
        {file.verdict !== "clean" && (
          <button
            type="button"
            onClick={() => onQuarantine(file)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 px-3 py-1.5 text-xs font-medium text-rose-800 transition hover:bg-rose-50 dark:border-rose-900 dark:text-rose-200 dark:hover:bg-rose-950"
          >
            <ShieldAlert size={14} />
            Quarantine
          </button>
        )}
      </div>
      {file.detections.length > 0 && (
        <ul className="mt-3 space-y-2 border-t border-[rgb(var(--border))] pt-3">
          {file.detections.map((hit, index) => (
            <li key={`${hit.engine}-${hit.name}-${index}`} className="text-sm">
              <p className="font-medium">
                {hit.name}{" "}
                <span className="text-xs font-normal text-[rgb(var(--muted))]">
                  ({hit.engine} · {hit.severity} · {hit.classification})
                </span>
              </p>
              <p className="text-[rgb(var(--muted))]">{hit.description}</p>
              <p className="mt-0.5 text-xs text-[rgb(var(--text))]">{hit.recommendation}</p>
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}

export function ScannerPage() {
  const {
    paths,
    running,
    step,
    progress,
    scan,
    error,
    history,
    quarantine,
    engine,
    loadingHistory,
    pickFiles,
    pickDirectory,
    start,
    cancel,
    openScan,
    deleteScan,
    exportReport,
    quarantineFile,
    restoreItem,
    deleteQuarantineItem,
  } = useScanner();
  const [pane, setPaneState] = useState<Pane>(() => {
    const saved = getMalwareScannerPane();
    return saved === "history" || saved === "quarantine" ? saved : "scan";
  });
  const setPane = (next: Pane) => {
    setPaneState(next);
    setMalwareScannerPane(next);
  };

  const flagged = useMemo(
    () => scan?.report?.results.filter((file) => file.verdict !== "clean") ?? [],
    [scan]
  );

  return (
    <div className="mx-auto max-w-5xl space-y-5 p-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Malware Scanner</h1>
          <p className="mt-1 text-sm text-[rgb(var(--muted))]">
            Hash signatures, static heuristics, and optional ClamAV — local, extensible adapters.
          </p>
        </div>
        {engine && (
          <div className="flex flex-wrap gap-1.5 text-xs text-[rgb(var(--muted))]">
            {engine.adapters.map((adapter) => (
              <span
                key={adapter.id}
                className={cn(
                  "rounded-full px-2.5 py-1",
                  adapter.available
                    ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200"
                    : "bg-black/5 dark:bg-white/10"
                )}
                title={adapter.message}
              >
                {adapter.id}
                {adapter.available ? "" : " off"}
              </span>
            ))}
          </div>
        )}
      </div>

      <Tabs
        items={[
          { id: "scan", label: "Scan", icon: ScanSearch },
          { id: "history", label: "History", icon: History, count: history.length },
          { id: "quarantine", label: "Quarantine", icon: Shield, count: quarantine.length },
        ]}
        value={pane}
        onChange={setPane}
        ariaLabel="Scanner sections"
      />

      {pane === "scan" ? (
        <>
          <section className="rounded-2xl border border-[rgb(var(--border))] bg-[rgb(var(--surface))] p-5 shadow-card dark:shadow-card-dark">
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={running}
                onClick={() => void pickFiles()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[rgb(var(--border))] px-3 py-2 text-sm transition hover:bg-black/5 disabled:opacity-50 dark:hover:bg-white/5"
              >
                <ScanSearch size={16} />
                Choose files
              </button>
              <button
                type="button"
                disabled={running}
                onClick={() => void pickDirectory()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[rgb(var(--border))] px-3 py-2 text-sm transition hover:bg-black/5 disabled:opacity-50 dark:hover:bg-white/5"
              >
                <FolderOpen size={16} />
                Choose folder
              </button>
              {running ? (
                <button
                  type="button"
                  onClick={() => void cancel()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-2 text-sm font-medium text-white transition hover:bg-rose-500"
                >
                  Cancel
                </button>
              ) : (
                <button
                  type="button"
                  disabled={!paths.length}
                  onClick={() => void start()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[rgb(var(--accent))] px-3 py-2 text-sm font-medium text-[rgb(var(--accent-foreground))] transition hover:opacity-90 disabled:opacity-50"
                >
                  <ShieldCheck size={16} />
                  Start scan
                </button>
              )}
            </div>
            {paths.length > 0 ? (
              <ul className="mt-3 space-y-1 text-xs text-[rgb(var(--muted))]">
                {paths.map((item) => (
                  <li key={item} className="break-all">
                    {item}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-3 text-sm text-[rgb(var(--muted))]">
                Select files or a folder. Skips node_modules/.git and caps deep trees for safety.
              </p>
            )}
          </section>

          {running ? (
            <section
              aria-live="polite"
              className="rounded-2xl border border-[rgb(var(--border))] bg-[rgb(var(--surface))] p-5 shadow-card dark:shadow-card-dark"
            >
              <div className="flex items-center gap-2 text-sm font-semibold">
                <Loader2 size={16} className="animate-spin" />
                Scanning…
              </div>
              <ol className="mt-3 space-y-2">
                {SCAN_STEPS.map((item) => {
                  const activeIndex = step ? SCAN_STEPS.findIndex((s) => s.id === step) : 0;
                  const index = SCAN_STEPS.findIndex((s) => s.id === item.id);
                  const done = index < activeIndex;
                  const active = index === activeIndex;
                  return (
                    <li
                      key={item.id}
                      className={cn(
                        "text-sm",
                        done || active ? "text-[rgb(var(--text))]" : "text-[rgb(var(--muted))]",
                        active && "font-medium"
                      )}
                    >
                      {item.label}
                      {active && progress && progress.total > 0
                        ? ` · ${progress.scanned}/${progress.total}`
                        : null}
                    </li>
                  );
                })}
              </ol>
              {progress?.current && (
                <p className="mt-2 break-all text-xs text-[rgb(var(--muted))]">{progress.current}</p>
              )}
            </section>
          ) : error ? (
            <AnalysisErrorCard error={error} fallbackTitle="Scan failed" titleOverrides={SCAN_ERROR_TITLES} />
          ) : scan?.report ? (
            <section className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-4">
                <Stat label="Files" value={scan.report.totalFiles} />
                <Stat label="Clean" value={scan.report.cleanCount} tone="clean" />
                <Stat label="Suspicious" value={scan.report.suspiciousCount} tone="suspicious" />
                <Stat label="Threats" value={scan.report.threatCount} tone="threat" />
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void exportReport(scan.id)}
                  className="rounded-lg border border-[rgb(var(--border))] px-3 py-1.5 text-xs transition hover:bg-black/5 dark:hover:bg-white/5"
                >
                  Copy report
                </button>
                <p className="self-center text-xs text-[rgb(var(--muted))]">
                  {(scan.report.durationMs / 1000).toFixed(1)}s · {scan.targetLabel}
                </p>
              </div>
              {flagged.length === 0 ? (
                <EmptyState
                  title="No threats found"
                  description="Every file in this scan looked clean to the enabled adapters."
                />
              ) : (
                <ul className="space-y-3">
                  {flagged.map((file) => (
                    <FileResultRow
                      key={file.path}
                      file={file}
                      onQuarantine={(item) =>
                        void quarantineFile({
                          path: item.path,
                          sha256: item.sha256,
                          verdict: item.verdict,
                          severity: item.severity,
                          detections: item.detections,
                        })
                      }
                    />
                  ))}
                </ul>
              )}
            </section>
          ) : (
            <EmptyState
              title="Scan files on this computer"
              description="Uses SHA-256 signatures (including EICAR), static heuristics, and ClamAV when installed. Never use real malware samples — use the EICAR test file."
            />
          )}
        </>
      ) : null}

      {pane === "history" ? (
        <AnalysisHistoryList
          items={history.map((item) => ({
            ...item,
            title: item.targetLabel,
            url: item.targetLabel,
          }))}
          loading={loadingHistory}
          onOpen={async (item) => {
            if (await openScan(item.id)) {
              setPane("scan");
            }
          }}
          onDelete={(item) => void deleteScan(item.id)}
          renderBadge={(item) => (
            <>
              <span className="rounded-full bg-black/5 px-2 py-0.5 tabular-nums dark:bg-white/10">
                {item.totalFiles} files
              </span>
              {item.threatCount > 0 && (
                <span className="rounded-full bg-rose-100 px-2 py-0.5 text-rose-800 dark:bg-rose-950 dark:text-rose-200">
                  {item.threatCount} threats
                </span>
              )}
            </>
          )}
          failedLabel={(item) => errorTitle(item.errorCode, SCAN_ERROR_TITLES) ?? "Failed"}
          emptyTitle="No scans yet"
          emptyDescription="Completed scans are saved here so you can reopen their reports."
          deleteLabel="Delete scan"
        />
      ) : null}

      {pane === "quarantine" ? (
        quarantine.length === 0 ? (
          <EmptyState
            title="Quarantine is empty"
            description="Flagged files you isolate are stored safely under the app data folder and cannot be run from there."
          />
        ) : (
          <ul className="space-y-3">
            {quarantine.map((item) => (
              <li
                key={item.id}
                className="rounded-xl border border-[rgb(var(--border))] bg-[rgb(var(--surface))] p-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-1.5 text-sm font-semibold">
                      <OctagonAlert size={16} className="text-rose-600" />
                      {item.verdict} · {item.severity || "unknown"}
                    </p>
                    <p className="mt-1 break-all text-xs text-[rgb(var(--muted))]">{item.originalPath}</p>
                    {item.sha256 && (
                      <p className="mt-1 font-mono text-[11px] text-[rgb(var(--muted))]">{item.sha256}</p>
                    )}
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => void restoreItem(item.id)}
                      className="rounded-lg border border-[rgb(var(--border))] px-3 py-1.5 text-xs transition hover:bg-black/5 dark:hover:bg-white/5"
                    >
                      Restore
                    </button>
                    <button
                      type="button"
                      onClick={() => void deleteQuarantineItem(item.id)}
                      className="inline-flex items-center gap-1 rounded-lg border border-rose-200 px-3 py-1.5 text-xs text-rose-800 transition hover:bg-rose-50 dark:border-rose-900 dark:text-rose-200 dark:hover:bg-rose-950"
                    >
                      <Trash2 size={12} />
                      Delete
                    </button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )
      ) : null}
    </div>
  );
}

function Stat({
  label,
  value,
  tone,
}: {
  label: string;
  value: number;
  tone?: "clean" | "suspicious" | "threat";
}) {
  return (
    <div className="rounded-xl border border-[rgb(var(--border))] bg-[rgb(var(--surface))] px-4 py-3">
      <p className="text-xs text-[rgb(var(--muted))]">{label}</p>
      <p
        className={cn(
          "mt-1 text-2xl font-semibold tabular-nums",
          tone === "clean" && "text-emerald-700 dark:text-emerald-300",
          tone === "suspicious" && "text-amber-700 dark:text-amber-300",
          tone === "threat" && "text-rose-700 dark:text-rose-300"
        )}
      >
        {value}
      </p>
    </div>
  );
}
