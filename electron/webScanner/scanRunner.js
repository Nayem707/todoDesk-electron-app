import { safeFetch } from "../webAnalyze/safeFetch.js";
import { WebAnalyzeError, toWebAnalyzeError } from "../webAnalyze/errors.js";
import { parseTargetUrl, strictUrlPolicy } from "../webAnalyze/urlSafety.js";
import { analyzeCookies } from "./analyzers/cookies.js";
import { analyzeDns } from "./analyzers/dns.js";
import { analyzeExposure } from "./analyzers/exposure.js";
import { analyzeHeaders } from "./analyzers/headers.js";
import { analyzeReputation } from "./analyzers/reputation.js";
import { detectTechnology } from "./analyzers/technology.js";
import { probeTls } from "./analyzers/tls.js";
import { makeFinding, scoreFindings } from "./findings.js";

export const WEB_SCAN_STEPS = [
  "resolving",
  "fetching",
  "tls",
  "headers",
  "dns",
  "exposure",
  "reputation",
  "saving",
];

/**
 * Security-focused website scan using safeFetch (no page JS execution).
 * Distinct from Web Audit (Playwright SEO/a11y/perf).
 *
 * @param {unknown} inputUrl
 * @param {{ signal?: AbortSignal, onProgress?: (step: string) => void }} [options]
 */
export async function runWebScan(inputUrl, { signal, onProgress = () => {} } = {}) {
  const started = Date.now();
  const url = parseTargetUrl(inputUrl);
  onProgress("resolving");
  await strictUrlPolicy.assertHostAllowed(url.hostname);
  throwIfAborted(signal);

  onProgress("fetching");
  const response = await safeFetch(url.toString(), {
    urlPolicy: strictUrlPolicy,
    method: "GET",
    timeoutMs: 12_000,
    maxRedirects: 5,
    readBody: true,
    maxBodyBytes: 120_000,
    signal,
  });

  if (response.error === "cancelled") {
    throw new WebAnalyzeError("CANCELLED", "The scan was cancelled.");
  }
  if (response.error === "blocked") {
    throw new WebAnalyzeError("UNSUPPORTED_URL", "Local and private network addresses cannot be scanned.");
  }
  if (response.error === "dns") {
    throw new WebAnalyzeError("UNREACHABLE", "The website could not be found. Check the address.");
  }
  if (response.error === "timeout") {
    throw new WebAnalyzeError("TIMEOUT", "The website took too long to respond.");
  }
  if (response.error === "redirects") {
    throw new WebAnalyzeError("TOO_MANY_REDIRECTS", "Too many redirects were followed.");
  }
  if (response.error || response.status == null) {
    throw new WebAnalyzeError("UNREACHABLE", "The website is unreachable right now.");
  }

  const finalUrl = response.finalUrl || url.toString();
  let finalParsed;
  try {
    finalParsed = new URL(finalUrl);
  } catch {
    throw new WebAnalyzeError("UNSUPPORTED_URL", "The final URL after redirects is invalid.");
  }
  const https = finalParsed.protocol === "https:";
  /** @type {import('./findings.js').makeFinding extends Function ? any[] : any[]} */
  const findings = [];

  findings.push(
    makeFinding({
      id: "avail-ok",
      category: "availability",
      title: "Website responded",
      severity: response.status >= 400 ? "medium" : "info",
      summary: `HTTP ${response.status} from ${finalParsed.host}`,
      evidence: `status=${response.status}; redirects=${response.redirects?.length ?? 0}`,
    })
  );

  if (response.redirects?.length) {
    findings.push(
      makeFinding({
        id: "redir-chain",
        category: "redirects",
        title: "Redirects followed",
        severity: "info",
        summary: `Followed ${response.redirects.length} redirect(s) with per-hop host checks.`,
        evidence: response.redirects.join(" → "),
      })
    );
  }

  onProgress("tls");
  throwIfAborted(signal);
  let tls = { ok: false, cert: null, protocol: null, findings: [] };
  if (https || url.protocol === "https:") {
    tls = await probeTls(finalParsed.hostname, { signal });
    findings.push(...tls.findings);
  } else {
    findings.push(
      makeFinding({
        id: "tls-skipped",
        category: "tls",
        title: "TLS probe skipped",
        severity: "high",
        summary: "Final URL is not HTTPS, so certificate details were not collected.",
        recommendation: "Serve the site over HTTPS.",
      })
    );
  }

  onProgress("headers");
  throwIfAborted(signal);
  const headers = response.headers || {};
  findings.push(...analyzeHeaders(headers, { https }));
  findings.push(...analyzeCookies(headers, { https }));

  const technology = detectTechnology({
    headers,
    body: response.body,
    finalUrl,
  });

  onProgress("dns");
  throwIfAborted(signal);
  const dns = await analyzeDns(finalParsed.hostname, { signal });
  findings.push(...dns.findings);

  onProgress("exposure");
  throwIfAborted(signal);
  findings.push(
    ...(await analyzeExposure(finalParsed.origin, { urlPolicy: strictUrlPolicy, signal }))
  );

  onProgress("reputation");
  findings.push(
    ...analyzeReputation({
      url,
      finalUrl,
      redirects: response.redirects || [],
    })
  );

  onProgress("saving");
  const severityCounts = countSeverities(findings);
  const overallScore = scoreFindings(findings);

  return {
    url: url.toString(),
    finalUrl,
    domain: finalParsed.hostname,
    available: true,
    httpStatus: response.status,
    https,
    durationMs: Date.now() - started,
    scannedAt: new Date().toISOString(),
    overallScore,
    severityCounts,
    tls: {
      ok: tls.ok,
      authorized: tls.authorized ?? null,
      protocol: tls.protocol ?? null,
      certificate: tls.cert ?? null,
    },
    dns: dns.records,
    technology,
    redirects: response.redirects || [],
    findings,
    disclaimer:
      "This report lists configuration and heuristic findings only. It does not prove the site is free of malware or phishing.",
  };
}

function countSeverities(findings) {
  const counts = { critical: 0, high: 0, medium: 0, low: 0, info: 0 };
  for (const f of findings) {
    if (counts[f.severity] != null) {
      counts[f.severity] += 1;
    }
  }
  return counts;
}

function throwIfAborted(signal) {
  if (signal?.aborted) {
    throw new WebAnalyzeError("CANCELLED", "The scan was cancelled.");
  }
}

export { toWebAnalyzeError };
