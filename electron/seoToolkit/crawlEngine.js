import { parseTargetUrl } from "../webAnalyze/urlSafety.js";
import { WebAnalyzeError } from "../webAnalyze/errors.js";
import { fetchPublic } from "./fetchBody.js";
import { extractHtmlFacts, sameHost } from "./htmlExtract.js";
import { issue, summarizeIssues } from "./issues.js";
import { isAllowedByRobots, parseRobotsTxt } from "./robotsTxt.js";

const SKIP_EXT = /\.(pdf|jpg|jpeg|png|gif|webp|svg|zip|mp4|mp3|css|js|woff2?|ico)(\?|$)/i;

/**
 * @param {string} inputUrl
 * @param {{
 *   signal?: AbortSignal,
 *   timeoutMs?: number,
 *   maxDepth?: number,
 *   maxUrls?: number,
 *   concurrency?: number,
 *   respectRobots?: boolean,
 *   emit?: (payload: object) => void,
 *   requestId?: string,
 * }} [options]
 */
export async function runSeoCrawl(inputUrl, options = {}) {
  const started = Date.now();
  const start = parseTargetUrl(inputUrl);
  const timeoutMs = options.timeoutMs ?? 8000;
  const maxDepth = clamp(options.maxDepth, 0, 5, 2);
  const maxUrls = clamp(options.maxUrls, 1, 300, 60);
  const concurrency = clamp(options.concurrency, 1, 6, 3);
  const emit = options.emit || (() => {});
  const requestId = options.requestId;
  const issues = [];

  throwIfAborted(options.signal);
  emit({ requestId, step: "robots", detail: "Fetching robots.txt" });
  const robotsFetch = await fetchPublic(`${start.origin}/robots.txt`, {
    signal: options.signal,
    timeoutMs,
    maxBodyBytes: 80_000,
  });
  const robots = parseRobotsTxt(robotsFetch.body || "");
  if (robotsFetch.status === 200) {
    issues.push(issue("pass", "ROBOTS_OK", "robots.txt fetched"));
  } else {
    issues.push(issue("warning", "ROBOTS_MISSING", `robots.txt HTTP ${robotsFetch.status ?? robotsFetch.error}`));
  }

  /** @type {{ url: string, depth: number }[]} */
  const queue = [{ url: start.toString(), depth: 0 }];
  const seen = new Set([normalize(start.toString())]);
  /** @type {any[]} */
  const pages = [];

  while (queue.length && pages.length < maxUrls) {
    throwIfAborted(options.signal);
    const batch = [];
    while (batch.length < concurrency && queue.length && pages.length + batch.length < maxUrls) {
      batch.push(queue.shift());
    }
    emit({
      requestId,
      step: "crawl",
      detail: `Crawled ${pages.length}/${maxUrls}`,
      done: pages.length,
      total: maxUrls,
    });

    const results = await Promise.all(
      batch.map(async (item) => {
        throwIfAborted(options.signal);
        if (options.respectRobots !== false && !isAllowedByRobots(robots, item.url)) {
          return { skipped: true, url: item.url, depth: item.depth, reason: "robots" };
        }
        const fetched = await fetchPublic(item.url, {
          signal: options.signal,
          timeoutMs,
          readBody: true,
        });
        const facts = extractHtmlFacts(fetched.body || "", fetched.finalUrl || item.url);
        return {
          skipped: false,
          url: item.url,
          depth: item.depth,
          status: fetched.status,
          error: fetched.error,
          redirects: fetched.redirects || [],
          finalUrl: fetched.finalUrl,
          ...facts,
        };
      })
    );

    for (const page of results) {
      if (!page) continue;
      if (page.skipped) {
        issues.push(issue("warning", "ROBOTS_BLOCKED", "Skipped by robots.txt", page.url));
        continue;
      }
      pages.push(page);
      if (page.error) {
        issues.push(issue("critical", "FETCH_FAILED", page.error, page.url));
      } else if (page.status && page.status >= 400) {
        issues.push(issue("critical", "BROKEN", `HTTP ${page.status}`, page.url));
      } else if (page.redirects?.length) {
        issues.push(issue("warning", "REDIRECT_CHAIN", `${page.redirects.length} redirect(s)`, page.url));
      }
      if (page.status === 200) {
        if (!page.title) issues.push(issue("critical", "MISSING_TITLE", "Missing title", page.url));
        else if (page.title.length < 10 || page.title.length > 60) {
          issues.push(issue("warning", "TITLE_LENGTH", `Title length ${page.title.length}`, page.url));
        } else issues.push(issue("pass", "TITLE_OK", "Title present", page.url));

        if (!page.description) issues.push(issue("warning", "MISSING_DESCRIPTION", "Missing meta description", page.url));
        else issues.push(issue("pass", "DESCRIPTION_OK", "Meta description present", page.url));

        if (!page.h1?.length) issues.push(issue("warning", "MISSING_H1", "Missing H1", page.url));
        else if (page.h1.length > 1) issues.push(issue("warning", "MULTIPLE_H1", `${page.h1.length} H1 tags`, page.url));

        if (page.noindex) issues.push(issue("warning", "NOINDEX", "Page is noindex", page.url));

        if (page.canonical) {
          if (!sameHost(page.canonical, start.toString())) {
            issues.push(issue("warning", "CANONICAL_OFFSITE", `Canonical points off-site: ${page.canonical}`, page.url));
          }
        }

        if (page.hreflang?.length) {
          const langs = page.hreflang.map((row) => row.lang.toLowerCase());
          if (new Set(langs).size !== langs.length) {
            issues.push(issue("warning", "HREFLANG_DUP", "Duplicate hreflang values", page.url));
          }
          if (!langs.includes("x-default") && langs.length > 1) {
            issues.push(issue("warning", "HREFLANG_XDEFAULT", "hreflang set has no x-default", page.url));
          }
        }
      }

      if (page.depth < maxDepth && page.links) {
        for (const link of page.links) {
          if (!sameHost(link, start.toString()) || SKIP_EXT.test(link)) continue;
          const key = normalize(link);
          if (seen.has(key)) continue;
          try {
            parseTargetUrl(link);
          } catch {
            continue;
          }
          seen.add(key);
          queue.push({ url: link, depth: page.depth + 1 });
        }
      }
    }
  }

  flagDuplicates(pages, "title", "DUPLICATE_TITLE", issues);
  flagDuplicates(pages, "description", "DUPLICATE_DESCRIPTION", issues);

  if (pages.some((page) => page.canonical)) {
    for (const page of pages) {
      if (page.canonical && page.hreflang?.length) {
        const canonHost = page.canonical;
        const mismatch = page.hreflang.filter((alt) => alt.href === canonHost && alt.lang);
        void mismatch;
      }
    }
  }

  const counts = summarizeIssues(issues);
  return {
    kind: "crawl",
    url: start.toString(),
    title: `SEO crawl · ${start.hostname}`,
    durationMs: Date.now() - started,
    options: { maxDepth, maxUrls, concurrency, timeoutMs },
    robots: { status: robotsFetch.status },
    pages: pages.map((page) => ({
      url: page.url,
      finalUrl: page.finalUrl,
      depth: page.depth,
      status: page.status,
      error: page.error,
      redirects: page.redirects,
      title: page.title,
      description: page.description,
      h1: page.h1,
      canonical: page.canonical,
      robots: page.robots,
      noindex: page.noindex,
      hreflang: page.hreflang,
    })),
    issues,
    totals: counts,
    overallScore: score(counts),
  };
}

function flagDuplicates(pages, field, code, issues) {
  const map = new Map();
  for (const page of pages) {
    const value = (page[field] || "").trim().toLowerCase();
    if (!value || page.status !== 200) continue;
    if (!map.has(value)) map.set(value, []);
    map.get(value).push(page.url);
  }
  for (const [value, urls] of map) {
    if (urls.length > 1) {
      issues.push(issue("warning", code, `Duplicate ${field} on ${urls.length} pages: "${value.slice(0, 80)}"`, urls[0]));
    }
  }
}

function normalize(url) {
  try {
    const parsed = new URL(url);
    parsed.hash = "";
    let path = parsed.pathname.replace(/\/$/, "") || "/";
    return `${parsed.hostname.replace(/^www\./, "")}${path}${parsed.search}`.toLowerCase();
  } catch {
    return url;
  }
}

function clamp(value, min, max, fallback) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.round(n)));
}

function score(counts) {
  const total = counts.critical + counts.warning + counts.passed;
  if (!total) return null;
  return Math.round(((counts.passed + counts.warning * 0.5) / total) * 100);
}

function throwIfAborted(signal) {
  if (signal?.aborted) {
    throw new WebAnalyzeError("CANCELLED", "The SEO crawl was stopped.");
  }
}
