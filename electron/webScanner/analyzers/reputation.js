import { makeFinding } from "../findings.js";

const SUSPICIOUS_TLDS = new Set(["zip", "mov", "tk", "gq", "ml", "cf", "ga", "top", "xyz"]);
const PHISH_WORDS = ["login", "signin", "verify", "account", "secure", "update", "banking", "paypal", "wallet"];

/**
 * Local reputation heuristics only. Optional VirusTotal is stubbed (no API key required).
 * Never claims a site is malware-free.
 * @param {{ url: URL, finalUrl: string, redirects: string[] }} input
 */
export function analyzeReputation({ url, finalUrl, redirects }) {
  /** @type {ReturnType<typeof makeFinding>[]} */
  const findings = [];
  const host = url.hostname.toLowerCase();
  const labels = host.split(".");
  const tld = labels[labels.length - 1] || "";

  if (SUSPICIOUS_TLDS.has(tld)) {
    findings.push(
      makeFinding({
        id: "rep-tld",
        category: "reputation",
        title: "Uncommon / higher-risk TLD",
        severity: "low",
        summary: `Domain uses TLD “.${tld}”, which appears often in abuse reports.`,
        evidence: `hostname=${host}`,
        recommendation: "Treat with extra caution; verify the owner independently.",
      })
    );
  }

  if (labels.some((part) => part.length > 30) || host.length > 60) {
    findings.push(
      makeFinding({
        id: "rep-long-host",
        category: "reputation",
        title: "Unusually long hostname",
        severity: "low",
        summary: "Very long hostnames are sometimes used in phishing kits.",
        evidence: `hostname length=${host.length}`,
      })
    );
  }

  const path = `${url.pathname}${url.search}`.toLowerCase();
  const hits = PHISH_WORDS.filter((word) => host.includes(word) || path.includes(word));
  if (hits.length >= 2) {
    findings.push(
      makeFinding({
        id: "rep-phish-words",
        category: "reputation",
        title: "Phishing-like URL keywords",
        severity: "medium",
        summary: "Multiple login/account keywords appear in the host or path.",
        evidence: `keywords=${hits.join(",")}`,
        recommendation: "Confirm the domain ownership before entering credentials.",
      })
    );
  }

  if (redirects.length >= 3) {
    findings.push(
      makeFinding({
        id: "rep-redirect-chain",
        category: "reputation",
        title: "Long redirect chain",
        severity: "low",
        summary: `Followed ${redirects.length} redirect(s) before the final page.`,
        evidence: redirects.slice(0, 5).join(" → "),
        recommendation: "Long chains can hide the real destination; verify the final host.",
      })
    );
  }

  try {
    const finalHost = new URL(finalUrl).hostname.toLowerCase();
    if (finalHost !== host && !finalHost.endsWith(`.${host}`) && !host.endsWith(`.${finalHost}`)) {
      findings.push(
        makeFinding({
          id: "rep-host-change",
          category: "reputation",
          title: "Redirect changed site host",
          severity: "medium",
          summary: "The final host differs from the requested host.",
          evidence: `${host} → ${finalHost}`,
          recommendation: "Confirm you intended to leave the original domain.",
        })
      );
    }
  } catch {
    // ignore
  }

  findings.push(
    makeFinding({
      id: "rep-disclaimer",
      category: "reputation",
      title: "No clean bill of health",
      severity: "info",
      summary:
        "Absence of local heuristic hits does not mean the site is safe or malware-free.",
      evidence: "VirusTotal / cloud TI not queried (optional adapter not configured).",
      recommendation: "Use additional threat intelligence for high-risk decisions.",
    })
  );

  // Extensibility hook: when a VT API key exists, call adapters/virustotal.js here.
  findings.push({
    ...makeFinding({
      id: "rep-vt-status",
      category: "reputation",
      title: "VirusTotal integration",
      severity: "info",
      summary: "VirusTotal URL lookup is available as a future adapter; not enabled in this build.",
      evidence: "adapter=disabled",
    }),
  });

  return findings;
}
