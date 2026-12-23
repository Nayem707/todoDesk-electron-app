import { useEffect, useMemo, useState } from "react";
import { FileSearch, Globe, History, Search } from "lucide-react";
import { toast } from "sonner";
import { AnalysisErrorCard } from "../../../components/AnalysisErrorCard";
import { AnalysisHistoryList, hostOf } from "../../../components/AnalysisHistoryList";
import { AnalysisProgress } from "../../../components/AnalysisProgress";
import { EmptyState } from "../../../components/EmptyState";
import { Tabs } from "../../../components/Tabs";
import { UrlAnalyzeForm } from "../../../components/UrlAnalyzeForm";
import { getSeoToolkitPane, setSeoToolkitPane, useSeoToolkit } from "../../../hooks/useSeoToolkit";
import { seoToolkitService } from "../../../services/seoToolkitService";
import type { GscSite, GscStatus, SeoIssue, SeoToolkitPane, SeoToolkitReport } from "../../../types/seoToolkit";
import { cn } from "../../../utils/cn";
import { getErrorMessage } from "../../../utils/errors";

const SITEMAP_STEPS = [
  { id: "start", label: "Starting" },
  { id: "robots", label: "robots.txt" },
  { id: "discover", label: "Discover sitemap" },
  { id: "parse", label: "Parse XML" },
  { id: "status", label: "Check URL status" },
];

const CRAWL_STEPS = [
  { id: "start", label: "Starting" },
  { id: "robots", label: "robots.txt" },
  { id: "crawl", label: "Crawl pages" },
];

export function SeoToolkitPage() {
  const toolkit = useSeoToolkit();
  const [pane, setPaneState] = useState<SeoToolkitPane>(() => getSeoToolkitPane());
  const setPane = (next: SeoToolkitPane) => {
    setPaneState(next);
    setSeoToolkitPane(next);
  };

  return (
    <div className="space-y-5">
      <Tabs
        items={[
          { id: "sitemap", label: "Sitemap", icon: FileSearch },
          { id: "crawl", label: "Crawler", icon: Globe },
          { id: "gsc", label: "Search Console", icon: Search },
          { id: "history", label: "History", icon: History, count: toolkit.history.length },
        ]}
        value={pane}
        onChange={setPane}
        ariaLabel="SEO Toolkit sections"
      />

      {pane === "history" ? (
        <AnalysisHistoryList
          items={toolkit.history}
          loading={toolkit.loadingHistory}
          onOpen={(item) => {
            void toolkit.openReport(item.id).then(() => setPane(item.kind === "crawl" ? "crawl" : "sitemap"));
          }}
          onDelete={(item) => void toolkit.deleteReport(item.id)}
          renderBadge={(item) => (
            <span className="text-xs text-[rgb(var(--muted))]">
              {item.kind} · {item.overallScore ?? "—"}
            </span>
          )}
          failedLabel={(item) => item.errorMessage || "Scan failed"}
          emptyTitle="No SEO scans yet"
          emptyDescription="Run a sitemap check or site crawl to save a report here."
          deleteLabel="Delete report"
        />
      ) : pane === "gsc" ? (
        <SearchConsolePanel />
      ) : (
        <ScanPane mode={pane === "crawl" ? "crawl" : "sitemap"} toolkit={toolkit} />
      )}
    </div>
  );
}

function ScanPane({
  mode,
  toolkit,
}: {
  mode: "sitemap" | "crawl";
  toolkit: ReturnType<typeof useSeoToolkit>;
}) {
  const steps = mode === "crawl" ? CRAWL_STEPS : SITEMAP_STEPS;
  return (
    <>
      <UrlAnalyzeForm
        inputId={`seo-${mode}-url`}
        value={toolkit.url}
        onChange={toolkit.setUrl}
        running={toolkit.running}
        onSubmit={() => void toolkit.start(mode)}
        onCancel={() => void toolkit.cancel()}
        submitLabel={mode === "crawl" ? "Start crawl" : "Check sitemap"}
        submitIcon={mode === "crawl" ? Globe : FileSearch}
        placeholder="https://example.com"
        hint={
          mode === "crawl"
            ? "Crawls public same-site pages only. Local and private addresses are blocked."
            : "Discovers sitemap.xml via robots.txt and common paths, then validates XML and URL status."
        }
      />

      {mode === "crawl" && (
        <div className="grid gap-3 rounded-2xl border border-[rgb(var(--border))] bg-[rgb(var(--surface))] p-4 sm:grid-cols-3">
          <NumberField label="Max depth" value={toolkit.maxDepth} min={0} max={5} onChange={toolkit.setMaxDepth} />
          <NumberField label="Max URLs" value={toolkit.maxUrls} min={1} max={300} onChange={toolkit.setMaxUrls} />
          <NumberField
            label="Concurrency"
            value={toolkit.concurrency}
            min={1}
            max={6}
            onChange={toolkit.setConcurrency}
          />
        </div>
      )}

      {toolkit.running ? (
        <AnalysisProgress
          step={toolkit.progress?.step ?? "start"}
          steps={steps}
          title={toolkit.progress?.detail || (mode === "crawl" ? "Crawling site…" : "Checking sitemap…")}
        />
      ) : toolkit.error ? (
        <AnalysisErrorCard
          error={toolkit.error}
          fallbackTitle="SEO scan failed"
          titleOverrides={{ CANCELLED: "Scan stopped", BUSY: "Scan in progress" }}
        />
      ) : toolkit.run?.report ? (
        <SeoReportCard
          runId={toolkit.run.id}
          report={toolkit.run.report}
          onExport={(format) => void toolkit.exportReport(toolkit.run!.id, format)}
        />
      ) : (
        <EmptyState
          title={mode === "crawl" ? "Crawl a website" : "Validate a sitemap"}
          description={
            mode === "crawl"
              ? "Find broken links, missing titles, duplicate metadata, noindex, canonicals and hreflang."
              : "Parse sitemap indexes, flag duplicates and invalid URLs, and check HTTP status codes."
          }
        />
      )}
    </>
  );
}

function NumberField({
  label,
  value,
  min,
  max,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
}) {
  return (
    <label className="text-sm">
      <span className="text-[rgb(var(--muted))]">{label}</span>
      <input
        type="number"
        min={min}
        max={max}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
        className="mt-1 w-full rounded-lg border border-[rgb(var(--border))] bg-transparent px-3 py-2"
      />
    </label>
  );
}

function SeoReportCard({
  runId,
  report,
  onExport,
}: {
  runId: string;
  report: SeoToolkitReport;
  onExport: (format: "json" | "csv" | "pdf") => void;
}) {
  const [filter, setFilter] = useState<"all" | SeoIssue["severity"]>("all");
  const issues = useMemo(
    () => (filter === "all" ? report.issues : report.issues.filter((item) => item.severity === filter)),
    [filter, report.issues]
  );

  return (
    <section className="space-y-4 rounded-2xl border border-[rgb(var(--border))] bg-[rgb(var(--surface))] p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">{report.title}</h2>
          <p className="mt-1 text-sm text-[rgb(var(--muted))]">
            {hostOf(report.url)} · score {report.overallScore ?? "—"} · {Math.round(report.durationMs / 100) / 10}s
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {(["json", "csv", "pdf"] as const).map((format) => (
            <button
              key={format}
              type="button"
              onClick={() => onExport(format)}
              className="rounded-lg border border-[rgb(var(--border))] px-3 py-1.5 text-xs uppercase"
            >
              {format}
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <Stat label="Critical" value={report.totals.critical} tone="text-rose-600" />
        <Stat label="Warning" value={report.totals.warning} tone="text-amber-600" />
        <Stat label="Passed" value={report.totals.passed} tone="text-emerald-600" />
      </div>

      <div className="flex flex-wrap gap-2">
        {(["all", "critical", "warning", "pass"] as const).map((item) => (
          <button
            key={item}
            type="button"
            onClick={() => setFilter(item)}
            className={cn(
              "rounded-lg border px-3 py-1 text-xs capitalize",
              filter === item ? "border-[rgb(var(--accent))] bg-[rgb(var(--accent))]/10" : "border-[rgb(var(--border))]"
            )}
          >
            {item}
          </button>
        ))}
      </div>

      <ul className="max-h-80 space-y-2 overflow-auto text-sm">
        {issues.slice(0, 200).map((item, index) => (
          <li key={`${item.code}-${index}`} className="rounded-lg border border-[rgb(var(--border))] px-3 py-2">
            <span
              className={cn(
                "mr-2 text-xs font-semibold uppercase",
                item.severity === "critical"
                  ? "text-rose-600"
                  : item.severity === "warning"
                    ? "text-amber-600"
                    : "text-emerald-600"
              )}
            >
              {item.severity}
            </span>
            {item.message}
            {item.url ? <span className="mt-1 block text-xs text-[rgb(var(--muted))]">{item.url}</span> : null}
          </li>
        ))}
      </ul>
      <p className="text-xs text-[rgb(var(--muted))]">Report id {runId}</p>
    </section>
  );
}

function Stat({ label, value, tone }: { label: string; value: number; tone: string }) {
  return (
    <div className="rounded-xl border border-[rgb(var(--border))] p-3">
      <p className="text-xs text-[rgb(var(--muted))]">{label}</p>
      <p className={cn("text-xl font-semibold", tone)}>{value}</p>
    </div>
  );
}

function SearchConsolePanel() {
  const [status, setStatus] = useState<GscStatus | null>(null);
  const [clientId, setClientId] = useState("");
  const [clientSecret, setClientSecret] = useState("");
  const [sites, setSites] = useState<GscSite[]>([]);
  const [siteUrl, setSiteUrl] = useState("");
  const [sitemaps, setSitemaps] = useState<unknown[]>([]);
  const [feedpath, setFeedpath] = useState("");
  const [inspectUrl, setInspectUrl] = useState("");
  const [inspectResult, setInspectResult] = useState("");
  const [analytics, setAnalytics] = useState("");
  const [busy, setBusy] = useState(false);

  const refresh = async () => {
    try {
      const next = await seoToolkitService.gscStatus();
      setStatus(next);
      if (next.connected) {
        const list = await seoToolkitService.gscSites();
        setSites(list);
        if (!siteUrl && list[0]) setSiteUrl(list[0].siteUrl);
      }
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not load Search Console status."));
    }
  };

  useEffect(() => {
    void refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    try {
      await fn();
    } catch (error) {
      toast.error(getErrorMessage(error, "Search Console request failed."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <section className="space-y-3 rounded-2xl border border-[rgb(var(--border))] bg-[rgb(var(--surface))] p-5">
        <h2 className="text-sm font-semibold">Google Search Console</h2>
        <p className="text-sm text-[rgb(var(--muted))]">
          Create a Desktop OAuth client in Google Cloud, enable the Search Console API, then paste the client ID
          and secret. Tokens stay in the main process. See docs/SEO_TOOLKIT.md.
        </p>
        <p className="text-xs text-[rgb(var(--muted))]">
          Status: {status?.connected ? "connected" : "not connected"}
          {status?.configured ? ` · client ${status.clientIdHint}` : " · credentials not saved"}
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          <input
            value={clientId}
            onChange={(event) => setClientId(event.target.value)}
            placeholder="OAuth client ID"
            className="rounded-lg border border-[rgb(var(--border))] bg-transparent px-3 py-2 text-sm"
          />
          <input
            type="password"
            value={clientSecret}
            onChange={(event) => setClientSecret(event.target.value)}
            placeholder="OAuth client secret"
            className="rounded-lg border border-[rgb(var(--border))] bg-transparent px-3 py-2 text-sm"
          />
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              void run(async () => {
                await seoToolkitService.gscSaveConfig({ clientId, clientSecret });
                setClientSecret("");
                await refresh();
                toast.success("Credentials saved in the main process");
              })
            }
            className="rounded-lg border border-[rgb(var(--border))] px-3 py-2 text-sm"
          >
            Save credentials
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              void run(async () => {
                await seoToolkitService.gscConnect();
                await refresh();
                toast.success("Search Console connected");
              })
            }
            className="rounded-lg bg-[rgb(var(--accent))] px-3 py-2 text-sm font-medium text-[rgb(var(--accent-foreground))]"
          >
            Connect Google
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              void run(async () => {
                await seoToolkitService.gscDisconnect();
                setSites([]);
                await refresh();
              })
            }
            className="rounded-lg border border-[rgb(var(--border))] px-3 py-2 text-sm"
          >
            Disconnect
          </button>
        </div>
      </section>

      {status?.connected && (
        <section className="space-y-3 rounded-2xl border border-[rgb(var(--border))] bg-[rgb(var(--surface))] p-5">
          <label className="block text-sm">
            Property
            <select
              value={siteUrl}
              onChange={(event) => setSiteUrl(event.target.value)}
              className="mt-1 w-full rounded-lg border border-[rgb(var(--border))] bg-transparent px-3 py-2"
            >
              {sites.map((site) => (
                <option key={site.siteUrl} value={site.siteUrl}>
                  {site.siteUrl} ({site.permissionLevel})
                </option>
              ))}
            </select>
          </label>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busy || !siteUrl}
              onClick={() =>
                void run(async () => {
                  setSitemaps(await seoToolkitService.gscSitemaps(siteUrl));
                })
              }
              className="rounded-lg border border-[rgb(var(--border))] px-3 py-2 text-sm"
            >
              Load sitemaps
            </button>
            <button
              type="button"
              disabled={busy || !siteUrl}
              onClick={() =>
                void run(async () => {
                  const data = await seoToolkitService.gscAnalytics(siteUrl, {});
                  setAnalytics(JSON.stringify(data, null, 2));
                })
              }
              className="rounded-lg border border-[rgb(var(--border))] px-3 py-2 text-sm"
            >
              Search analytics (28 days)
            </button>
          </div>
          <div className="flex flex-wrap gap-2">
            <input
              value={feedpath}
              onChange={(event) => setFeedpath(event.target.value)}
              placeholder="https://example.com/sitemap.xml"
              className="min-w-[240px] flex-1 rounded-lg border border-[rgb(var(--border))] bg-transparent px-3 py-2 text-sm"
            />
            <button
              type="button"
              disabled={busy || !siteUrl}
              onClick={() =>
                void run(async () => {
                  await seoToolkitService.gscSubmitSitemap(siteUrl, feedpath);
                  toast.success("Sitemap submitted");
                  setSitemaps(await seoToolkitService.gscSitemaps(siteUrl));
                })
              }
              className="rounded-lg border border-[rgb(var(--border))] px-3 py-2 text-sm"
            >
              Submit
            </button>
            <button
              type="button"
              disabled={busy || !siteUrl}
              onClick={() =>
                void run(async () => {
                  await seoToolkitService.gscDeleteSitemap(siteUrl, feedpath);
                  toast.success("Sitemap removed");
                  setSitemaps(await seoToolkitService.gscSitemaps(siteUrl));
                })
              }
              className="rounded-lg border border-[rgb(var(--border))] px-3 py-2 text-sm"
            >
              Delete
            </button>
          </div>
          {sitemaps.length > 0 && (
            <pre className="max-h-48 overflow-auto rounded-lg bg-black/5 p-3 text-xs dark:bg-white/5">
              {JSON.stringify(sitemaps, null, 2)}
            </pre>
          )}
          <div className="flex flex-wrap gap-2">
            <input
              value={inspectUrl}
              onChange={(event) => setInspectUrl(event.target.value)}
              placeholder="URL to inspect"
              className="min-w-[240px] flex-1 rounded-lg border border-[rgb(var(--border))] bg-transparent px-3 py-2 text-sm"
            />
            <button
              type="button"
              disabled={busy || !siteUrl}
              onClick={() =>
                void run(async () => {
                  const data = await seoToolkitService.gscInspect(siteUrl, inspectUrl);
                  setInspectResult(JSON.stringify(data, null, 2));
                })
              }
              className="rounded-lg border border-[rgb(var(--border))] px-3 py-2 text-sm"
            >
              Inspect URL
            </button>
          </div>
          {inspectResult && (
            <pre className="max-h-56 overflow-auto rounded-lg bg-black/5 p-3 text-xs dark:bg-white/5">{inspectResult}</pre>
          )}
          {analytics && (
            <pre className="max-h-56 overflow-auto rounded-lg bg-black/5 p-3 text-xs dark:bg-white/5">{analytics}</pre>
          )}
        </section>
      )}
    </div>
  );
}
