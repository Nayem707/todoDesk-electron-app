import { useMemo, useState } from "react";
import { History, Shield } from "lucide-react";
import { AnalysisErrorCard, errorTitle } from "../../../components/AnalysisErrorCard";
import { AnalysisHistoryList } from "../../../components/AnalysisHistoryList";
import { AnalysisProgress } from "../../../components/AnalysisProgress";
import { EmptyState } from "../../../components/EmptyState";
import { Tabs } from "../../../components/Tabs";
import { UrlAnalyzeForm } from "../../../components/UrlAnalyzeForm";
import { getWebScannerPane, setWebScannerPane, useWebScanner } from "../../../hooks/useWebScanner";
import type { WebScanFinding, WebScanSeverity, WebScanStep } from "../../../types/webScanner";
import { cn } from "../../../utils/cn";

type Pane = "scan" | "history";

const STEPS: { id: WebScanStep; label: string }[] = [
  { id: "resolving", label: "Resolving host" },
  { id: "fetching", label: "Fetching response" },
  { id: "tls", label: "Checking TLS" },
  { id: "headers", label: "Analyzing headers" },
  { id: "dns", label: "Checking DNS" },
  { id: "exposure", label: "Probing exposures" },
  { id: "reputation", label: "Reputation heuristics" },
  { id: "saving", label: "Saving report" },
];

const ERROR_TITLES: Record<string, string> = {
  CANCELLED: "Scan stopped",
  BUSY: "Scan in progress",
};

const SEVERITY_ORDER: WebScanSeverity[] = ["critical", "high", "medium", "low", "info"];

function severityClass(severity: string) {
  if (severity === "critical" || severity === "high") {
    return "bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-200";
  }
  if (severity === "medium") {
    return "bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200";
  }
  if (severity === "low") {
    return "bg-sky-100 text-sky-900 dark:bg-sky-950 dark:text-sky-200";
  }
  return "bg-black/5 text-[rgb(var(--muted))] dark:bg-white/10";
}

function FindingCard({ finding }: { finding: WebScanFinding }) {
  return (
    <li className="rounded-xl border border-[rgb(var(--border))] bg-[rgb(var(--surface))] p-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className={cn("rounded-full px-2 py-0.5 text-xs font-medium capitalize", severityClass(finding.severity))}>
          {finding.severity}
        </span>
        <span className="text-xs text-[rgb(var(--muted))]">{finding.category}</span>
      </div>
      <p className="mt-2 text-sm font-semibold">{finding.title}</p>
      <p className="mt-1 text-sm text-[rgb(var(--muted))]">{finding.summary}</p>
      {finding.evidence && (
        <p className="mt-2 break-all font-mono text-[11px] text-[rgb(var(--muted))]">{finding.evidence}</p>
      )}
      {finding.recommendation && (
        <p className="mt-2 text-xs text-[rgb(var(--text))]">Fix: {finding.recommendation}</p>
      )}
    </li>
  );
}

/** Web Scanner tool body; rendered inside the Web Analyze page. */
export function WebScannerPage() {
  const {
    url,
    setUrl,
    running,
    step,
    scan,
    error,
    history,
    loadingHistory,
    start,
    cancel,
    openScan,
    deleteScan,
    exportReport,
  } = useWebScanner();
  const [pane, setPaneState] = useState<Pane>(() =>
    getWebScannerPane() === "history" ? "history" : "scan"
  );
  const setPane = (next: Pane) => {
    setPaneState(next);
    setWebScannerPane(next);
  };

  const grouped = useMemo(() => {
    const findings = scan?.report?.findings ?? [];
    return SEVERITY_ORDER.map((severity) => ({
      severity,
      items: findings.filter((f) => f.severity === severity),
    })).filter((group) => group.items.length);
  }, [scan]);

  return (
    <div className="space-y-5">
      <Tabs
        items={[
          { id: "scan", label: "Scan", icon: Shield },
          { id: "history", label: "History", icon: History, count: history.length },
        ]}
        value={pane}
        onChange={setPane}
        ariaLabel="Web Scanner sections"
      />

      {pane === "scan" ? (
        <>
          <UrlAnalyzeForm
            inputId="web-scanner-url"
            value={url}
            onChange={setUrl}
            running={running}
            onSubmit={() => void start()}
            onCancel={() => void cancel()}
            submitLabel="Scan website"
            submitIcon={Shield}
            placeholder="https://example.com"
            hint="Security configuration scan only: TLS, headers, DNS, exposure probes, and reputation heuristics. Does not run page JavaScript. Private/local addresses are blocked."
          />

          {running ? (
            <AnalysisProgress step={step} steps={STEPS} title="Scanning website…" />
          ) : error ? (
            <AnalysisErrorCard error={error} fallbackTitle="Scan failed" titleOverrides={ERROR_TITLES} />
          ) : scan?.report ? (
            <section className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-4">
                <Stat label="Score" value={scan.report.overallScore ?? "–"} />
                <Stat label="Critical" value={scan.report.severityCounts.critical} tone="bad" />
                <Stat label="High" value={scan.report.severityCounts.high} tone="bad" />
                <Stat label="HTTP" value={scan.report.httpStatus} />
              </div>
              <p className="text-xs text-[rgb(var(--muted))]">{scan.report.disclaimer}</p>
              <div className="flex flex-wrap gap-2">
                <ExportButton label="Copy JSON" onClick={() => void exportReport(scan.id, "json")} />
                <ExportButton label="Copy CSV" onClick={() => void exportReport(scan.id, "csv")} />
                <ExportButton label="Copy text" onClick={() => void exportReport(scan.id, "txt")} />
              </div>
              {scan.report.technology.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {scan.report.technology.map((tech) => (
                    <span
                      key={`${tech.name}-${tech.evidence}`}
                      className="rounded-full bg-black/5 px-2.5 py-1 text-xs dark:bg-white/10"
                      title={`${tech.confidence}: ${tech.evidence}`}
                    >
                      {tech.name} · {tech.confidence}
                    </span>
                  ))}
                </div>
              )}
              {grouped.map((group) => (
                <div key={group.severity} className="space-y-2">
                  <h3 className="text-sm font-semibold capitalize">{group.severity}</h3>
                  <ul className="space-y-3">
                    {group.items.map((finding) => (
                      <FindingCard key={finding.id} finding={finding} />
                    ))}
                  </ul>
                </div>
              ))}
            </section>
          ) : (
            <EmptyState
              title="Scan a website’s security posture"
              description="Checks HTTPS/TLS, security headers, cookies, DNS email auth records, common exposure paths, and local reputation heuristics. Separate from Web Audit’s SEO/accessibility focus."
            />
          )}
        </>
      ) : (
        <AnalysisHistoryList
          items={history.map((item) => ({
            ...item,
            title: item.domain || item.url,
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
                Score {item.overallScore ?? "–"}
              </span>
              {item.criticalCount > 0 && (
                <span className="rounded-full bg-rose-100 px-2 py-0.5 text-rose-800 dark:bg-rose-950 dark:text-rose-200">
                  {item.criticalCount} critical
                </span>
              )}
            </>
          )}
          failedLabel={(item) => errorTitle(item.errorCode, ERROR_TITLES) ?? "Failed"}
          emptyTitle="No web scans yet"
          emptyDescription="Security scans you run are saved here."
          deleteLabel="Delete scan"
        />
      )}
    </div>
  );
}

function Stat({
  label,
  value,
  tone,
}: {
  label: string;
  value: string | number;
  tone?: "bad";
}) {
  return (
    <div className="rounded-xl border border-[rgb(var(--border))] bg-[rgb(var(--surface))] px-4 py-3">
      <p className="text-xs text-[rgb(var(--muted))]">{label}</p>
      <p
        className={cn(
          "mt-1 text-2xl font-semibold tabular-nums",
          tone === "bad" && Number(value) > 0 && "text-rose-700 dark:text-rose-300"
        )}
      >
        {value}
      </p>
    </div>
  );
}

function ExportButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="rounded-lg border border-[rgb(var(--border))] px-3 py-1.5 text-xs transition hover:bg-black/5 dark:hover:bg-white/5"
    >
      {label}
    </button>
  );
}
