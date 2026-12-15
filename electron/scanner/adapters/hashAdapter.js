import crypto from "crypto";

/** Official EICAR antivirus test string (harmless). */
export const EICAR_STRING =
  "X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*";

export const EICAR_SHA256 = crypto.createHash("sha256").update(EICAR_STRING, "utf8").digest("hex");

/** @type {Map<string, { name: string, severity: string, classification: string }>} */
const KNOWN_HASHES = new Map([
  [
    EICAR_SHA256,
    {
      name: "EICAR-Test-File",
      severity: "high",
      classification: "test-signature",
    },
  ],
]);

export const hashAdapter = {
  id: "hash",
  label: "Hash signatures",

  /**
   * @param {{ meta: { sha256: string, path: string, name: string } }} ctx
   */
  async scan(ctx) {
    const known = KNOWN_HASHES.get(ctx.meta.sha256.toLowerCase());
    if (!known) {
      return [];
    }
    return [
      {
        engine: "hash",
        severity: known.severity,
        confidence: 1,
        classification: known.classification,
        name: known.name,
        description: `SHA-256 matched known signature “${known.name}”.`,
        recommendation: known.classification === "test-signature"
          ? "This is the harmless EICAR test file. Quarantine only if you are testing the scanner."
          : "Quarantine or delete this file. Do not open or run it.",
      },
    ];
  },
};

/**
 * @param {string} sha256
 * @param {{ name: string, severity?: string, classification?: string }} info
 */
export function registerKnownHash(sha256, info) {
  KNOWN_HASHES.set(String(sha256).toLowerCase(), {
    name: info.name,
    severity: info.severity || "high",
    classification: info.classification || "malware",
  });
}
