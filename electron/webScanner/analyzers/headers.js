import { makeFinding } from "../findings.js";

/**
 * Security-header analysis from a safeFetch response (distinct from Web Audit's page-DOM checks).
 * @param {Record<string, string>} headers
 * @param {{ https: boolean }} ctx
 */
export function analyzeHeaders(headers, { https }) {
  const h = lowerHeaders(headers);
  /** @type {ReturnType<typeof makeFinding>[]} */
  const findings = [];

  if (!https) {
    findings.push(
      makeFinding({
        id: "hdr-https",
        category: "headers",
        title: "Site not served over HTTPS",
        severity: "critical",
        summary: "The final response used plain HTTP.",
        evidence: "protocol=http",
        recommendation: "Enable HTTPS and redirect all HTTP traffic to HTTPS.",
      })
    );
  }

  const hsts = h["strict-transport-security"] || "";
  const hstsAge = Number(/max-age=(\d+)/i.exec(hsts)?.[1] ?? 0);
  if (https) {
    findings.push(
      makeFinding({
        id: "hdr-hsts",
        category: "headers",
        title: "HTTP Strict Transport Security",
        severity: !hsts ? "high" : hstsAge < 15_552_000 ? "medium" : "info",
        summary: !hsts
          ? "HSTS header is missing."
          : hstsAge < 15_552_000
            ? "HSTS is set with a short max-age."
            : "HSTS is configured.",
        evidence: hsts ? `Strict-Transport-Security: ${hsts}` : "header missing",
        recommendation: !hsts || hstsAge < 15_552_000
          ? "Send Strict-Transport-Security: max-age=31536000; includeSubDomains."
          : null,
      })
    );
  }

  const csp = h["content-security-policy"] || "";
  findings.push(
    makeFinding({
      id: "hdr-csp",
      category: "headers",
      title: "Content-Security-Policy",
      severity: csp ? "info" : "medium",
      summary: csp ? "CSP header is present." : "No Content-Security-Policy header.",
      evidence: csp ? truncate(csp, 240) : "header missing",
      recommendation: csp ? null : "Add a Content-Security-Policy tailored to the site.",
    })
  );

  const nosniff = /nosniff/i.test(h["x-content-type-options"] || "");
  findings.push(
    makeFinding({
      id: "hdr-nosniff",
      category: "headers",
      title: "X-Content-Type-Options",
      severity: nosniff ? "info" : "low",
      summary: nosniff ? "nosniff is set." : "X-Content-Type-Options: nosniff is missing.",
      evidence: h["x-content-type-options"] || "header missing",
      recommendation: nosniff ? null : "Send X-Content-Type-Options: nosniff.",
    })
  );

  const frame = h["x-frame-options"] || "";
  const frameAncestors = /frame-ancestors/i.test(csp);
  findings.push(
    makeFinding({
      id: "hdr-frame",
      category: "headers",
      title: "Clickjacking protection",
      severity: frame || frameAncestors ? "info" : "medium",
      summary: frame || frameAncestors
        ? "Framing controls are present."
        : "No X-Frame-Options or CSP frame-ancestors.",
      evidence: frame || (frameAncestors ? "CSP frame-ancestors" : "missing"),
      recommendation: frame || frameAncestors ? null : "Send X-Frame-Options: SAMEORIGIN or CSP frame-ancestors.",
    })
  );

  const referrer = h["referrer-policy"] || "";
  findings.push(
    makeFinding({
      id: "hdr-referrer",
      category: "headers",
      title: "Referrer-Policy",
      severity: referrer ? "info" : "low",
      summary: referrer ? "Referrer-Policy is set." : "Referrer-Policy is missing.",
      evidence: referrer || "header missing",
      recommendation: referrer ? null : "Send Referrer-Policy: strict-origin-when-cross-origin.",
    })
  );

  const permissions = h["permissions-policy"] || h["feature-policy"] || "";
  findings.push(
    makeFinding({
      id: "hdr-permissions",
      category: "headers",
      title: "Permissions-Policy",
      severity: "info",
      summary: permissions ? "Permissions-Policy is set." : "Permissions-Policy is not set (optional).",
      evidence: permissions ? truncate(permissions, 200) : "header missing",
    })
  );

  return findings;
}

function lowerHeaders(headers) {
  /** @type {Record<string, string>} */
  const out = {};
  for (const [key, value] of Object.entries(headers || {})) {
    out[String(key).toLowerCase()] = String(value);
  }
  return out;
}

function truncate(value, max) {
  return value.length <= max ? value : `${value.slice(0, max)}…`;
}
