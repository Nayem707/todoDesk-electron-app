import { useState, type ComponentType } from "react";
import { Gauge, Route, Search, Shield, type LucideIcon } from "lucide-react";
import { patchAppSession } from "../../../session/sessionClient";
import type { WebAnalyzeToolId } from "../../../types/session";
import { cn } from "../../../utils/cn";
import { SeoToolkitPage } from "../seotoolkit/SeoToolkitPage";
import { TraceroutePage } from "../traceroute/TraceroutePage";
import { WebAuditPage } from "../audit/WebAuditPage";
import { WebScannerPage } from "../scanner/WebScannerPage";

type WebAnalyzeTool = WebAnalyzeToolId;

/** Adding a Web Analyze tool only needs an entry here. */
const TOOLS: {
  id: WebAnalyzeTool;
  label: string;
  icon: LucideIcon;
  description: string;
  component: ComponentType;
}[] = [
  {
    id: "webScanner",
    label: "Web Scanner",
    icon: Shield,
    description: "Security posture: TLS, headers, DNS, exposures, and reputation heuristics.",
    component: WebScannerPage,
  },
  {
    id: "webAudit",
    label: "Web Audit",
    icon: Gauge,
    description: "Check a page's SEO, accessibility, performance, security, HTML, links and images.",
    component: WebAuditPage,
  },
  {
    id: "traceroute",
    label: "Traceroute",
    icon: Route,
    description: "See the journey from your computer to any destination.",
    component: TraceroutePage,
  },
  {
    id: "seoToolkit",
    label: "SEO Toolkit",
    icon: Search,
    description: "Sitemaps, site crawl, SEO reports, and Google Search Console.",
    component: SeoToolkitPage,
  },
];

/** Remembered across navigation / app restarts so returning to Web Analyze reopens the last tool. */
let lastTool: WebAnalyzeTool = "webScanner";

export function restoreWebAnalyzeTool(tool?: string | null) {
  if (tool === "webScanner" || tool === "webAudit" || tool === "traceroute" || tool === "seoToolkit") {
    lastTool = tool;
  }
}

export function WebAnalyzePage() {
  const [tool, setToolState] = useState<WebAnalyzeTool>(lastTool);
  const active = TOOLS.find((item) => item.id === tool) ?? TOOLS[0];
  const ActiveTool = active?.component;

  const setTool = (next: WebAnalyzeTool) => {
    lastTool = next;
    setToolState(next);
    patchAppSession({ webAnalyze: { tool: next } });
  };

  return (
    <div className="mx-auto max-w-5xl space-y-5 p-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Web Analyze</h1>
          <p className="mt-1 text-sm text-[rgb(var(--muted))]">{active?.description}</p>
        </div>
        <div
          role="group"
          aria-label="Web Analyze tool"
          className="flex items-center rounded-lg border border-[rgb(var(--border))] bg-[rgb(var(--surface))] p-0.5"
        >
          {TOOLS.map((item) => {
            const Icon = item.icon;
            const selected = item.id === tool;
            return (
              <button
                key={item.id}
                type="button"
                aria-pressed={selected}
                onClick={() => setTool(item.id)}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm transition",
                  selected
                    ? "bg-[rgb(var(--accent))] font-medium text-[rgb(var(--accent-foreground))]"
                    : "text-[rgb(var(--muted))] hover:text-[rgb(var(--text))]"
                )}
              >
                <Icon size={14} />
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      {ActiveTool && <ActiveTool />}
    </div>
  );
}
