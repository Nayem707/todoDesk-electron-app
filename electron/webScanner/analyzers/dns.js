import dns from "dns/promises";
import { makeFinding } from "../findings.js";

/**
 * Basic DNS / email-auth related checks (read-only lookups).
 * @param {string} hostname
 * @param {{ signal?: AbortSignal }} [options]
 */
export async function analyzeDns(hostname, { signal } = {}) {
  if (signal?.aborted) {
    return { findings: [], records: {} };
  }
  const host = hostname.replace(/\.$/, "").toLowerCase();
  /** @type {Record<string, string[]>} */
  const records = {};
  /** @type {ReturnType<typeof makeFinding>[]} */
  const findings = [];

  try {
    records.a = (await dns.resolve4(host).catch(() => [])).map(String);
    records.aaaa = (await dns.resolve6(host).catch(() => [])).map(String);
  } catch {
    // ignore
  }

  let txt = [];
  try {
    txt = (await dns.resolveTxt(host)).map((parts) => parts.join(""));
    records.txt = txt;
  } catch {
    records.txt = [];
  }

  const spf = txt.find((row) => /^v=spf1/i.test(row));
  findings.push(
    makeFinding({
      id: "dns-spf",
      category: "dns",
      title: "SPF record",
      severity: spf ? "info" : "low",
      summary: spf ? "An SPF TXT record was found." : "No SPF record found on the apex/host.",
      evidence: spf ? truncate(spf, 200) : "no v=spf1 TXT",
      recommendation: spf ? null : "Publish an SPF TXT record if this domain sends email.",
    })
  );

  let dmarc = [];
  try {
    dmarc = (await dns.resolveTxt(`_dmarc.${host}`)).map((parts) => parts.join(""));
  } catch {
    dmarc = [];
  }
  const dmarcRow = dmarc.find((row) => /v=DMARC1/i.test(row));
  findings.push(
    makeFinding({
      id: "dns-dmarc",
      category: "dns",
      title: "DMARC record",
      severity: dmarcRow ? "info" : "low",
      summary: dmarcRow ? "A DMARC policy was found." : "No DMARC record at _dmarc." + host,
      evidence: dmarcRow ? truncate(dmarcRow, 200) : "missing",
      recommendation: dmarcRow ? null : "Add a DMARC record to reduce spoofing risk.",
    })
  );

  return { findings, records };
}

function truncate(value, max) {
  return value.length <= max ? value : `${value.slice(0, max)}…`;
}
