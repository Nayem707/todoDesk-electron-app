const TITLE_RE = /<title\b[^>]*>([\s\S]*?)<\/title>/i;
const H1_RE = /<h1\b[^>]*>([\s\S]*?)<\/h1>/gi;
const META_RE = /<meta\b([^>]*)>/gi;
const LINK_RE = /<link\b([^>]*)>/gi;
const A_RE = /<a\b([^>]*)>/gi;
const ATTR_RE = (name) => new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, "i");

function attr(tag, name) {
  const match = ATTR_RE(name).exec(tag);
  if (!match) return "";
  return (match[1] ?? match[2] ?? match[3] ?? "").trim();
}

function text(value) {
  return String(value || "")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * @param {string} html
 * @param {string} pageUrl
 */
export function extractHtmlFacts(html, pageUrl) {
  const source = String(html || "");
  const title = text(TITLE_RE.exec(source)?.[1] || "");
  const h1 = [];
  H1_RE.lastIndex = 0;
  let h1Match;
  while ((h1Match = H1_RE.exec(source)) && h1.length < 8) {
    h1.push(text(h1Match[1]));
  }

  let description = "";
  let robots = "";
  META_RE.lastIndex = 0;
  let metaMatch;
  while ((metaMatch = META_RE.exec(source))) {
    const tag = metaMatch[1] || "";
    const name = (attr(tag, "name") || attr(tag, "property")).toLowerCase();
    const content = attr(tag, "content");
    if (name === "description" && !description) description = content;
    if (name === "robots" && !robots) robots = content;
  }

  let canonical = "";
  const hreflang = [];
  LINK_RE.lastIndex = 0;
  let linkMatch;
  while ((linkMatch = LINK_RE.exec(source))) {
    const tag = linkMatch[1] || "";
    const rel = attr(tag, "rel").toLowerCase();
    const href = attr(tag, "href");
    if (rel.split(/\s+/).includes("canonical") && href && !canonical) {
      canonical = absolutize(href, pageUrl);
    }
    if (rel.split(/\s+/).includes("alternate")) {
      const lang = attr(tag, "hreflang");
      if (lang && href) {
        hreflang.push({ lang, href: absolutize(href, pageUrl) });
      }
    }
  }

  const links = [];
  A_RE.lastIndex = 0;
  let aMatch;
  while ((aMatch = A_RE.exec(source)) && links.length < 400) {
    const href = attr(aMatch[1] || "", "href");
    if (!href || href.startsWith("#") || href.startsWith("javascript:") || href.startsWith("mailto:")) {
      continue;
    }
    const abs = absolutize(href, pageUrl);
    if (abs) links.push(abs);
  }

  const xRobots = "";
  const noindex = /\bnoindex\b/i.test(robots);
  return {
    title,
    description,
    h1,
    canonical,
    robots,
    noindex,
    hreflang,
    links: [...new Set(links)],
    xRobots,
  };
}

function absolutize(href, base) {
  try {
    const url = new URL(href, base);
    if (url.protocol !== "http:" && url.protocol !== "https:") return "";
    url.hash = "";
    return url.toString();
  } catch {
    return "";
  }
}

export function sameHost(a, b) {
  try {
    return new URL(a).hostname.replace(/^www\./, "") === new URL(b).hostname.replace(/^www\./, "");
  } catch {
    return false;
  }
}
