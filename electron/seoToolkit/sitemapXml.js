/**
 * Streaming-friendly sitemap XML parser: scans tags without building a full DOM.
 * Supports urlset, sitemapindex, gzip bodies, and common protocol fields.
 */

const LOC_RE = /<loc\b[^>]*>([\s\S]*?)<\/loc>/gi;
const URL_BLOCK_RE = /<url\b[^>]*>([\s\S]*?)<\/url>/gi;
const SITEMAP_BLOCK_RE = /<sitemap\b[^>]*>([\s\S]*?)<\/sitemap>/gi;
const TAG_RE = (name) => new RegExp(`<${name}\\b[^>]*>([\\s\\S]*?)</${name}>`, "i");

export function decodeXml(value) {
  return String(value || "")
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&")
    .trim();
}

function tagValue(block, name) {
  const match = TAG_RE(name).exec(block);
  return match ? decodeXml(match[1]) : "";
}

/**
 * @param {string} xml
 * @returns {{
 *   ok: boolean,
 *   kind: 'urlset' | 'sitemapindex' | 'unknown',
 *   errors: string[],
 *   urls: { loc: string, lastmod: string, changefreq: string, priority: string }[],
 *   sitemaps: { loc: string, lastmod: string }[],
 * }}
 */
export function parseSitemapXml(xml) {
  const errors = [];
  if (typeof xml !== "string" || !xml.trim()) {
    return { ok: false, kind: "unknown", errors: ["Empty sitemap body."], urls: [], sitemaps: [] };
  }
  const trimmed = xml.replace(/^\uFEFF/, "").trim();
  if (!trimmed.startsWith("<") || /<html[\s>]/i.test(trimmed.slice(0, 200))) {
    errors.push("Body is not XML (looks like HTML or plain text).");
  }
  const hasUrlset = /<urlset[\s>]/i.test(trimmed);
  const hasIndex = /<sitemapindex[\s>]/i.test(trimmed);
  if (!hasUrlset && !hasIndex) {
    errors.push("Missing <urlset> or <sitemapindex> root.");
  }
  if (hasUrlset && hasIndex) {
    errors.push("Document mixes urlset and sitemapindex.");
  }

  const kind = hasIndex ? "sitemapindex" : hasUrlset ? "urlset" : "unknown";
  const urls = [];
  const sitemaps = [];

  if (kind === "urlset") {
    let match;
    URL_BLOCK_RE.lastIndex = 0;
    while ((match = URL_BLOCK_RE.exec(trimmed))) {
      const loc = tagValue(match[1], "loc");
      urls.push({
        loc,
        lastmod: tagValue(match[1], "lastmod"),
        changefreq: tagValue(match[1], "changefreq"),
        priority: tagValue(match[1], "priority"),
      });
    }
    if (!urls.length) {
      // Fallback if <url> wrappers are missing but <loc> exists.
      LOC_RE.lastIndex = 0;
      let locMatch;
      while ((locMatch = LOC_RE.exec(trimmed))) {
        urls.push({ loc: decodeXml(locMatch[1]), lastmod: "", changefreq: "", priority: "" });
      }
    }
  } else if (kind === "sitemapindex") {
    let match;
    SITEMAP_BLOCK_RE.lastIndex = 0;
    while ((match = SITEMAP_BLOCK_RE.exec(trimmed))) {
      sitemaps.push({
        loc: tagValue(match[1], "loc"),
        lastmod: tagValue(match[1], "lastmod"),
      });
    }
  }

  return { ok: errors.length === 0, kind, errors, urls, sitemaps };
}

/**
 * @param {{ loc: string, lastmod?: string, changefreq?: string, priority?: string }[]} entries
 */
export function validateUrlEntries(entries) {
  const issues = [];
  const seen = new Map();
  const CHANGEFREQ = new Set(["always", "hourly", "daily", "weekly", "monthly", "yearly", "never"]);

  entries.forEach((entry, index) => {
    const loc = entry.loc || "";
    if (!loc) {
      issues.push({ severity: "critical", code: "MISSING_LOC", message: `Entry ${index + 1} has no <loc>.`, url: "" });
      return;
    }
    let parsed;
    try {
      parsed = new URL(loc);
    } catch {
      issues.push({ severity: "critical", code: "INVALID_URL", message: `Invalid URL: ${loc}`, url: loc });
      return;
    }
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      issues.push({
        severity: "critical",
        code: "UNSUPPORTED_URL",
        message: `URL is not http(s): ${loc}`,
        url: loc,
      });
    }
    const key = loc.replace(/\/$/, "").toLowerCase();
    if (seen.has(key)) {
      issues.push({
        severity: "warning",
        code: "DUPLICATE_URL",
        message: `Duplicate URL: ${loc}`,
        url: loc,
      });
    } else {
      seen.set(key, index);
    }
    if (entry.changefreq && !CHANGEFREQ.has(entry.changefreq.toLowerCase())) {
      issues.push({
        severity: "warning",
        code: "BAD_CHANGEFREQ",
        message: `Invalid changefreq "${entry.changefreq}" on ${loc}`,
        url: loc,
      });
    }
    if (entry.priority) {
      const n = Number(entry.priority);
      if (!Number.isFinite(n) || n < 0 || n > 1) {
        issues.push({
          severity: "warning",
          code: "BAD_PRIORITY",
          message: `Invalid priority "${entry.priority}" on ${loc}`,
          url: loc,
        });
      }
    }
    if (entry.lastmod && Number.isNaN(Date.parse(entry.lastmod))) {
      issues.push({
        severity: "warning",
        code: "BAD_LASTMOD",
        message: `Unparseable lastmod "${entry.lastmod}" on ${loc}`,
        url: loc,
      });
    }
  });

  return issues;
}

export const SITEMAP_CANDIDATES = [
  "/sitemap.xml",
  "/sitemap_index.xml",
  "/sitemap-index.xml",
  "/sitemaps.xml",
  "/sitemap/sitemap.xml",
];
