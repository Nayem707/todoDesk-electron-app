import { makeFinding } from "../findings.js";

const SENSITIVE = /sess|auth|token|sid|login|jwt|csrf|xsrf/i;

/**
 * Inspect Set-Cookie header strings only (values truncated).
 * @param {Record<string, string>} headers
 * @param {{ https: boolean }} ctx
 */
export function analyzeCookies(headers, { https }) {
  const raw = headers["set-cookie"] || headers["Set-Cookie"];
  if (!raw) {
    return [
      makeFinding({
        id: "cookie-none",
        category: "cookies",
        title: "No Set-Cookie on response",
        severity: "info",
        summary: "The scanned response did not set cookies.",
      }),
    ];
  }

  const lines = Array.isArray(raw) ? raw : String(raw).split(/,(?=\s*[^;]+=)/);
  /** @type {ReturnType<typeof makeFinding>[]} */
  const findings = [];
  let weak = 0;

  for (const line of lines) {
    const name = String(line).split("=")[0]?.trim() || "cookie";
    const lower = String(line).toLowerCase();
    const problems = [];
    if (https && !/; *secure/i.test(line)) {
      problems.push("missing Secure");
    }
    if (SENSITIVE.test(name) && !/; *httponly/i.test(line)) {
      problems.push("missing HttpOnly");
    }
    if (/samesite=none/i.test(lower) && !/; *secure/i.test(line)) {
      problems.push("SameSite=None without Secure");
    }
    if (problems.length) {
      weak += 1;
      findings.push(
        makeFinding({
          id: `cookie-weak-${weak}`,
          category: "cookies",
          title: `Weak cookie flags: ${name}`,
          severity: "medium",
          summary: `Cookie “${name}” lacks recommended security attributes.`,
          evidence: problems.join(", "),
          recommendation: "Set Secure, HttpOnly (for session cookies), and an explicit SameSite.",
        })
      );
    }
  }

  if (!weak) {
    findings.push(
      makeFinding({
        id: "cookie-ok",
        category: "cookies",
        title: "Cookie flags look reasonable",
        severity: "info",
        summary: `Inspected ${lines.length} Set-Cookie header(s); no obvious flag issues.`,
        evidence: "Names and flags only; values are not stored.",
      })
    );
  }
  return findings;
}
