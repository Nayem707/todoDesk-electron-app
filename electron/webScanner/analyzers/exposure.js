import { safeFetch } from "../../webAnalyze/safeFetch.js";
import { makeFinding } from "../findings.js";

/** Safe read-only probes for common misconfiguration paths. */
const PROBES = [
  { path: "/.env", id: "exp-env", title: ".env exposure" },
  { path: "/.git/HEAD", id: "exp-git", title: "Git metadata exposure" },
  { path: "/.git/config", id: "exp-git-config", title: "Git config exposure" },
  { path: "/wp-config.php.bak", id: "exp-wp-bak", title: "Backup config exposure" },
  { path: "/backup.sql", id: "exp-sql", title: "SQL backup exposure" },
  { path: "/server-status", id: "exp-status", title: "Server status exposure" },
  { path: "/phpinfo.php", id: "exp-phpinfo", title: "phpinfo exposure" },
];

/**
 * @param {string} origin
 * @param {{ urlPolicy: any, signal?: AbortSignal }} options
 */
export async function analyzeExposure(origin, { urlPolicy, signal }) {
  /** @type {ReturnType<typeof makeFinding>[]} */
  const findings = [];
  for (const probe of PROBES) {
    if (signal?.aborted) {
      break;
    }
    const url = `${origin.replace(/\/$/, "")}${probe.path}`;
    const response = await safeFetch(url, {
      urlPolicy,
      method: "GET",
      timeoutMs: 5_000,
      maxRedirects: 2,
      readBody: true,
      maxBodyBytes: 2_048,
      signal,
    });
    if (response.error || response.status == null) {
      continue;
    }
    if (response.status >= 200 && response.status < 300) {
      const body = String(response.body || "");
      const looksSensitive =
        probe.path.includes(".env")
          ? /=/.test(body)
          : probe.path.includes(".git")
            ? /ref:|\[core\]/i.test(body)
            : true;
      if (looksSensitive) {
        findings.push(
          makeFinding({
            id: probe.id,
            category: "exposure",
            title: probe.title,
            severity: "critical",
            summary: `A sensitive path responded successfully: ${probe.path}`,
            evidence: `HTTP ${response.status} at ${response.finalUrl}`,
            recommendation: "Block public access to this path immediately and rotate any exposed secrets.",
          })
        );
      }
    }
  }
  if (!findings.length) {
    findings.push(
      makeFinding({
        id: "exp-none",
        category: "exposure",
        title: "No common sensitive paths exposed",
        severity: "info",
        summary: "Probed common misconfiguration URLs; none returned clear sensitive content.",
        evidence: `Checked ${PROBES.length} paths with bounded GET requests.`,
      })
    );
  }
  return findings;
}
