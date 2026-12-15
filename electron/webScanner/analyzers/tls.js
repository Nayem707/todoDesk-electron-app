import tls from "tls";
import { makeFinding } from "../findings.js";

/**
 * Non-invasive TLS handshake to collect certificate metadata.
 * @param {string} hostname
 * @param {{ signal?: AbortSignal, port?: number, timeoutMs?: number }} [options]
 */
export function probeTls(hostname, { signal, port = 443, timeoutMs = 8_000 } = {}) {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (result) => {
      if (settled) {
        return;
      }
      settled = true;
      clearTimeout(timer);
      signal?.removeEventListener("abort", onAbort);
      resolve(result);
    };

    if (signal?.aborted) {
      finish({ ok: false, error: "cancelled", findings: [] });
      return;
    }

    /** @type {import('tls').TLSSocket | null} */
    let socket = null;
    const timer = setTimeout(() => {
      try {
        socket?.destroy();
      } catch {
        // ignore
      }
      finish({ ok: false, error: "timeout", findings: [timeoutFinding()] });
    }, timeoutMs);

    const onAbort = () => {
      try {
        socket?.destroy();
      } catch {
        // ignore
      }
      finish({ ok: false, error: "cancelled", findings: [] });
    };
    signal?.addEventListener("abort", onAbort, { once: true });

    try {
      socket = tls.connect(
        {
          host: hostname,
          port,
          servername: hostname,
          rejectUnauthorized: false,
          timeout: timeoutMs,
        },
        () => {
          try {
            const peerCert = socket?.getPeerCertificate?.() || null;
            const authorized = Boolean(socket?.authorized);
            const authError = asString(socket?.authorizationError);
            const protocol = asString(socket?.getProtocol?.());
            const cert = summarizeCert(peerCert);
            try {
              socket?.end();
            } catch {
              // ignore
            }
            finish({
              ok: true,
              authorized,
              protocol,
              cert,
              findings: buildTlsFindings({ authorized, protocol, cert, authError }),
            });
          } catch (error) {
            console.error("[webScanner:tls] probe failed", error);
            finish({ ok: false, error: "connect", findings: [connectFinding()] });
          }
        }
      );
    } catch (error) {
      console.error("[webScanner:tls] connect failed", error);
      finish({ ok: false, error: "connect", findings: [connectFinding()] });
      return;
    }

    socket.on("error", () => {
      finish({ ok: false, error: "connect", findings: [connectFinding()] });
    });
  });
}

/** Node peer cert fields are often nested objects — never interpolate them raw. */
function asString(value) {
  if (value == null) {
    return null;
  }
  if (typeof value === "string") {
    return value;
  }
  if (typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }
  if (value instanceof Error) {
    return value.message || value.name || "error";
  }
  if (typeof value === "object") {
    if (typeof value.CN === "string") {
      return value.CN;
    }
    if (typeof value.O === "string") {
      return value.O;
    }
    try {
      return JSON.stringify(value);
    } catch {
      return null;
    }
  }
  try {
    return String(value);
  } catch {
    return null;
  }
}

function summarizeCert(cert) {
  if (!cert || typeof cert !== "object" || !Object.keys(cert).length) {
    return null;
  }
  return {
    subject: asString(cert.subject?.CN) || asString(cert.subject?.O) || asString(cert.subject),
    issuer: asString(cert.issuer?.CN) || asString(cert.issuer?.O) || asString(cert.issuer),
    validFrom: asString(cert.valid_from),
    validTo: asString(cert.valid_to),
    fingerprint256: asString(cert.fingerprint256),
  };
}

function buildTlsFindings({ authorized, protocol, cert, authError }) {
  const findings = [];
  const issuer = asString(cert?.issuer);
  const validTo = asString(cert?.validTo);
  const proto = asString(protocol);

  if (!authorized) {
    findings.push(
      makeFinding({
        id: "tls-untrusted",
        category: "tls",
        title: "TLS certificate not trusted",
        severity: "high",
        summary: "The TLS certificate failed browser-equivalent trust checks.",
        evidence: authError || "unauthorized certificate",
        recommendation: "Install a certificate from a trusted CA and ensure the chain is complete.",
      })
    );
  } else {
    findings.push(
      makeFinding({
        id: "tls-trusted",
        category: "tls",
        title: "TLS certificate trusted",
        severity: "info",
        summary: "The certificate chain validated successfully in this probe.",
        evidence: issuer ? `Issuer: ${issuer}` : null,
      })
    );
  }

  if (validTo) {
    const expires = new Date(validTo);
    const days = Number.isNaN(expires.getTime())
      ? null
      : Math.floor((expires.getTime() - Date.now()) / 86_400_000);
    findings.push(
      makeFinding({
        id: "tls-expiry",
        category: "tls",
        title: "Certificate expiration",
        severity:
          days == null ? "info" : days < 0 ? "critical" : days < 14 ? "high" : days < 30 ? "medium" : "info",
        summary:
          days == null
            ? `Certificate validity end: ${validTo}`
            : days < 0
              ? "The certificate has expired."
              : `Certificate expires in ${days} day(s).`,
        evidence: `validTo=${validTo}`,
        recommendation: days != null && days < 30 ? "Renew the certificate and enable automatic renewal." : null,
      })
    );
  }

  if (proto) {
    const legacy = /^(SSLv3|TLSv1|TLSv1\.1)$/i.test(proto);
    findings.push(
      makeFinding({
        id: "tls-protocol",
        category: "tls",
        title: "TLS protocol",
        severity: legacy ? "high" : "info",
        summary: legacy ? `Negotiated legacy protocol ${proto}.` : `Negotiated ${proto}.`,
        evidence: `protocol=${proto}`,
        recommendation: legacy ? "Disable TLS 1.0/1.1 and require TLS 1.2+." : null,
      })
    );
  }
  return findings;
}

function timeoutFinding() {
  return makeFinding({
    id: "tls-timeout",
    category: "tls",
    title: "TLS probe timed out",
    severity: "medium",
    summary: "Could not complete a TLS handshake in time.",
    recommendation: "Check firewall rules and that HTTPS is reachable on port 443.",
  });
}

function connectFinding() {
  return makeFinding({
    id: "tls-connect",
    category: "tls",
    title: "TLS connection failed",
    severity: "high",
    summary: "HTTPS/TLS could not be established on port 443.",
    recommendation: "Ensure the site serves HTTPS and the certificate is configured.",
  });
}
