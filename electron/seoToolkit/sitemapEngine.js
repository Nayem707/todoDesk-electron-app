import { parseTargetUrl } from "../webAnalyze/urlSafety.js";
import { WebAnalyzeError } from "../webAnalyze/errors.js";
import { fetchPublic, fetchSitemapBody } from "./fetchBody.js";
import { issue, summarizeIssues } from "./issues.js";
import { mapPool } from "./pool.js";
import { isAllowedByRobots, parseRobotsTxt, robotsBlocksEverything } from "./robotsTxt.js";
import { parseSitemapXml, SITEMAP_CANDIDATES, validateUrlEntries } from "./sitemapXml.js";

const MAX_NESTED = 25;
const MAX_URLS = 4000;
const MAX_STATUS_CHECKS = 200;

/**
 * @param {string} inputUrl
 * @param {{
 *   signal?: AbortSignal,
 *   timeoutMs?: number,
 *   checkStatus?: boolean,
 *   emit?: (payload: object) => void,
 *   requestId?: string,
 * }} [options]
 */
export async function runSitemapScan(inputUrl, options = {}) {
  const started = Date.now();
  const origin = parseTargetUrl(inputUrl);
  const originUrl = origin.origin;
  const timeoutMs = options.timeoutMs ?? 8000;
  const emit = options.emit || (() => {});
  const requestId = options.requestId;
  const issues = [];
  const discovered = [];
  const checkedSitemaps = [];
  const allUrls = [];

  throwIfAborted(options.signal);
  emit({ requestId, step: "robots", detail: "Fetching robots.txt" });
  const robotsUrl = `${originUrl}/robots.txt`;
  const robotsFetch = await fetchPublic(robotsUrl, { signal: options.signal, timeoutMs, maxBodyBytes: 80_000 });
  const robots = parseRobotsTxt(robotsFetch.body || "");
  if (robotsFetch.status !== 200) {
    issues.push(issue("warning", "ROBOTS_MISSING", `robots.txt returned ${robotsFetch.status ?? robotsFetch.error}`));
  } else if (robotsBlocksEverything(robots)) {
    issues.push(issue("critical", "ROBOTS_BLOCK_ALL", "robots.txt disallows / for User-agent: *"));
  } else {
    issues.push(issue("pass", "ROBOTS_OK", "robots.txt fetched"));
  }

  const candidates = [
    ...robots.sitemaps,
    ...SITEMAP_CANDIDATES.map((path) => `${originUrl}${path}`),
  ];
  const uniqueCandidates = [...new Set(candidates)];

  emit({ requestId, step: "discover", detail: "Discovering sitemaps" });
  for (const candidate of uniqueCandidates) {
    throwIfAborted(options.signal);
    try {
      parseTargetUrl(candidate);
    } catch {
      continue;
    }
    const probe = await fetchSitemapBody(candidate, { signal: options.signal, timeoutMs });
    if (probe.status === 200 && probe.text) {
      const parsed = parseSitemapXml(probe.text);
      if (parsed.kind !== "unknown") {
        discovered.push({ url: candidate, status: probe.status, kind: parsed.kind });
        break;
      }
    }
  }

  if (!discovered.length) {
    issues.push(issue("critical", "SITEMAP_NOT_FOUND", "No sitemap.xml found via robots.txt or common paths."));
    return finish({
      originUrl,
      robotsUrl,
      robotsStatus: robotsFetch.status,
      discovered,
      checkedSitemaps,
      urls: [],
      issues,
      started,
    });
  }

  const queue = discovered.map((item) => item.url);
  const seenSitemaps = new Set();

  while (queue.length && seenSitemaps.size < MAX_NESTED && allUrls.length < MAX_URLS) {
    throwIfAborted(options.signal);
    const sitemapUrl = queue.shift();
    if (!sitemapUrl || seenSitemaps.has(sitemapUrl)) continue;
    seenSitemaps.add(sitemapUrl);
    emit({ requestId, step: "parse", detail: sitemapUrl, done: seenSitemaps.size, total: seenSitemaps.size + queue.length });

    const fetched = await fetchSitemapBody(sitemapUrl, { signal: options.signal, timeoutMs });
    const parsed = parseSitemapXml(fetched.text || "");
    const sitemapIssues = [];
    if (fetched.status !== 200) {
      sitemapIssues.push(issue("critical", "SITEMAP_HTTP", `Sitemap HTTP ${fetched.status ?? fetched.error}`, sitemapUrl));
    }
    for (const err of parsed.errors) {
      sitemapIssues.push(issue("critical", "SITEMAP_XML", err, sitemapUrl));
    }

    if (parsed.kind === "sitemapindex") {
      for (const child of parsed.sitemaps) {
        if (!child.loc) {
          sitemapIssues.push(issue("critical", "INDEX_MISSING_LOC", "Sitemap index entry missing <loc>", sitemapUrl));
          continue;
        }
        try {
          parseTargetUrl(child.loc);
          queue.push(child.loc);
        } catch {
          sitemapIssues.push(issue("critical", "INDEX_BAD_LOC", `Blocked or invalid nested sitemap: ${child.loc}`, child.loc));
        }
      }
      if (!parsed.sitemaps.length) {
        sitemapIssues.push(issue("warning", "EMPTY_INDEX", "Sitemap index has no <sitemap> entries.", sitemapUrl));
      }
    } else if (parsed.kind === "urlset") {
      const entryIssues = validateUrlEntries(parsed.urls);
      sitemapIssues.push(...entryIssues);
      for (const entry of parsed.urls) {
        if (allUrls.length >= MAX_URLS) break;
        if (!entry.loc) continue;
        allUrls.push({ ...entry, sitemap: sitemapUrl });
        if (!isAllowedByRobots(robots, entry.loc)) {
          sitemapIssues.push(
            issue("warning", "ROBOTS_BLOCKED", `URL blocked by robots.txt: ${entry.loc}`, entry.loc)
          );
        }
      }
      if (parsed.urls.length > 50000) {
        sitemapIssues.push(issue("critical", "TOO_MANY_URLS", "Sitemap exceeds 50,000 URL protocol limit.", sitemapUrl));
      }
    }

    if (!sitemapIssues.some((item) => item.severity === "critical")) {
      sitemapIssues.push(issue("pass", "SITEMAP_VALID", `Parsed ${parsed.kind}`, sitemapUrl));
    }
    issues.push(...sitemapIssues);
    checkedSitemaps.push({
      url: sitemapUrl,
      status: fetched.status,
      kind: parsed.kind,
      urlCount: parsed.urls.length,
      nestedCount: parsed.sitemaps.length,
    });
  }

  const uniqueLocs = [];
  const seenLoc = new Set();
  for (const row of allUrls) {
    const key = row.loc.replace(/\/$/, "").toLowerCase();
    if (seenLoc.has(key)) continue;
    seenLoc.add(key);
    uniqueLocs.push(row);
  }

  /** @type {{ url: string, status: number | null, error: string | null, redirects: string[] }[]} */
  let statuses = [];
  if (options.checkStatus !== false && uniqueLocs.length) {
    const sample = uniqueLocs.slice(0, MAX_STATUS_CHECKS);
    emit({ requestId, step: "status", detail: `Checking ${sample.length} URLs`, total: sample.length, done: 0 });
    let done = 0;
    statuses = await mapPool(
      sample,
      4,
      async (row) => {
        throwIfAborted(options.signal);
        let result = await fetchPublic(row.loc, {
          method: "HEAD",
          readBody: false,
          timeoutMs,
          signal: options.signal,
        });
        if (result.status === 405 || result.status === 403 || result.error) {
          result = await fetchPublic(row.loc, {
            method: "GET",
            readBody: false,
            timeoutMs,
            signal: options.signal,
          });
        }
        done += 1;
        emit({ requestId, step: "status", done, total: sample.length });
        if (result.status && result.status >= 400) {
          issues.push(issue("critical", "URL_HTTP", `HTTP ${result.status}`, row.loc));
        } else if (result.redirects?.length) {
          issues.push(issue("warning", "URL_REDIRECT", `Redirect chain (${result.redirects.length})`, row.loc));
        } else if (result.status === 200) {
          issues.push(issue("pass", "URL_OK", "HTTP 200", row.loc));
        } else if (result.error) {
          issues.push(issue("critical", "URL_FETCH", result.error, row.loc));
        }
        return {
          url: row.loc,
          status: result.status,
          error: result.error,
          redirects: result.redirects || [],
          finalUrl: result.finalUrl,
        };
      },
      options.signal
    );
    if (uniqueLocs.length > MAX_STATUS_CHECKS) {
      issues.push(
        issue(
          "warning",
          "STATUS_CAPPED",
          `Status checks limited to ${MAX_STATUS_CHECKS} of ${uniqueLocs.length} URLs.`
        )
      );
    }
  }

  return finish({
    originUrl,
    robotsUrl,
    robotsStatus: robotsFetch.status,
    discovered,
    checkedSitemaps,
    urls: uniqueLocs,
    statuses,
    issues,
    started,
  });
}

function finish(data) {
  const counts = summarizeIssues(data.issues);
  return {
    kind: "sitemap",
    url: data.originUrl,
    title: `Sitemap scan · ${data.originUrl}`,
    durationMs: Date.now() - data.started,
    robots: { url: data.robotsUrl, status: data.robotsStatus },
    discovered: data.discovered,
    sitemaps: data.checkedSitemaps,
    urls: data.urls,
    statuses: data.statuses || [],
    issues: data.issues,
    totals: counts,
    overallScore: score(counts),
  };
}

function score(counts) {
  const total = counts.critical + counts.warning + counts.passed;
  if (!total) return null;
  return Math.round(((counts.passed + counts.warning * 0.5) / total) * 100);
}

function throwIfAborted(signal) {
  if (signal?.aborted) {
    throw new WebAnalyzeError("CANCELLED", "The SEO scan was stopped.");
  }
}
