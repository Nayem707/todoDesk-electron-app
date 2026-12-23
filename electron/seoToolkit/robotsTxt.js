/**
 * Minimal robots.txt parser for User-agent: * (and Googlebot fallback).
 * Supports Allow / Disallow prefix rules and Sitemap: lines.
 */

/**
 * @param {string} body
 */
export function parseRobotsTxt(body) {
  const sitemaps = [];
  /** @type {{ allow: string[], disallow: string[] }} */
  const star = { allow: [], disallow: [] };
  /** @type {{ allow: string[], disallow: string[] }} */
  const google = { allow: [], disallow: [] };
  let agents = [];

  for (const rawLine of String(body || "").split(/\r?\n/)) {
    const line = rawLine.replace(/#.*$/, "").trim();
    if (!line) continue;
    const idx = line.indexOf(":");
    if (idx < 0) continue;
    const key = line.slice(0, idx).trim().toLowerCase();
    const value = line.slice(idx + 1).trim();
    if (key === "user-agent") {
      agents = [value.toLowerCase()];
      continue;
    }
    if (key === "sitemap" && value) {
      sitemaps.push(value);
      continue;
    }
    if (key !== "allow" && key !== "disallow") continue;
    const targets = [];
    if (agents.includes("*")) targets.push(star);
    if (agents.includes("googlebot")) targets.push(google);
    if (!targets.length) continue;
    for (const group of targets) {
      if (key === "allow") group.allow.push(value);
      else group.disallow.push(value);
    }
  }

  return { sitemaps, star, google };
}

/**
 * @param {ReturnType<typeof parseRobotsTxt>} robots
 * @param {string} urlString
 */
export function isAllowedByRobots(robots, urlString) {
  let path = "/";
  try {
    const url = new URL(urlString);
    path = `${url.pathname}${url.search}` || "/";
  } catch {
    return true;
  }
  const group = robots.star;
  const matchLen = (rules) =>
    rules.reduce((best, rule) => {
      if (!rule) return best;
      if (path.startsWith(rule) && rule.length > best) return rule.length;
      return best;
    }, -1);
  const allow = matchLen(group.allow);
  const deny = matchLen(group.disallow);
  if (deny < 0) return true;
  if (allow > deny) return true;
  return false;
}

export function robotsBlocksEverything(robots) {
  return robots.star.disallow.some((rule) => rule === "/");
}
