/**
 * Technology hints from headers and a small HTML peek.
 * Labels each item as detected (direct evidence) vs inferred (heuristic).
 * @param {{ headers: Record<string, string>, body?: string | null, finalUrl: string }} input
 */
export function detectTechnology({ headers, body, finalUrl }) {
  const h = {};
  for (const [key, value] of Object.entries(headers || {})) {
    h[String(key).toLowerCase()] = String(value);
  }
  /** @type {{ name: string, category: string, confidence: 'detected'|'inferred', evidence: string }[]} */
  const tech = [];

  const push = (name, category, confidence, evidence) => {
    if (!tech.some((t) => t.name === name)) {
      tech.push({ name, category, confidence, evidence });
    }
  };

  if (h.server) {
    push(h.server.split(/[\/\s]/)[0], "server", "detected", `Server: ${h.server}`);
  }
  if (h["x-powered-by"]) {
    push(h["x-powered-by"], "platform", "detected", `X-Powered-By: ${h["x-powered-by"]}`);
  }
  if (h["x-generator"]) {
    push(h["x-generator"], "cms", "detected", `X-Generator: ${h["x-generator"]}`);
  }
  if (h["cf-ray"] || /cloudflare/i.test(h.server || "")) {
    push("Cloudflare", "cdn", "detected", h["cf-ray"] ? `cf-ray=${h["cf-ray"]}` : "Server mentions cloudflare");
  }
  if (h["x-vercel-id"] || h["x-vercel-cache"]) {
    push("Vercel", "hosting", "detected", "Vercel response headers");
  }
  if (h["x-amz-cf-id"] || h["x-amz-request-id"]) {
    push("Amazon CloudFront/AWS", "cdn", "inferred", "AWS-style response headers");
  }
  if (h["x-shopify-stage"] || /shopify/i.test(h["x-shopid"] || "")) {
    push("Shopify", "cms", "detected", "Shopify headers");
  }

  const html = String(body || "");
  if (/wp-content|wordpress/i.test(html)) {
    push("WordPress", "cms", "inferred", "HTML references wp-content/wordpress");
  }
  if (/cdn\.jsdelivr\.net\/npm\/react|data-reactroot|__NEXT_DATA__/i.test(html)) {
    push("React/Next.js", "framework", "inferred", "React/Next markers in HTML");
  }
  if (/ng-version|ng-app/i.test(html)) {
    push("Angular", "framework", "inferred", "Angular markers in HTML");
  }
  if (/cdn\.jsdelivr\.net\/npm\/vue|data-v-[a-f0-9]/i.test(html)) {
    push("Vue.js", "framework", "inferred", "Vue markers in HTML");
  }
  if (/jquery[\.-]/i.test(html)) {
    push("jQuery", "library", "inferred", "jQuery script reference");
  }

  try {
    const host = new URL(finalUrl).hostname;
    if (host.endsWith(".github.io")) {
      push("GitHub Pages", "hosting", "detected", `host=${host}`);
    }
  } catch {
    // ignore
  }

  return tech;
}
