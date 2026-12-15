import fs from "fs";
import { EICAR_STRING } from "./hashAdapter.js";

/** Only peek at small files for content signatures. */
const CONTENT_SCAN_MAX_BYTES = 256 * 1024;

const SUSPICIOUS_NAMES = [/^\.?\$/, /invoice.*\.(exe|scr|js|vbs)$/i, /password.*\.(exe|scr)$/i];

export const staticAdapter = {
  id: "static",
  label: "Static heuristics",

  /**
   * @param {{ meta: { path: string, name: string, size: number, doubleExtension: boolean, extension: string | null, kind: string }, signal?: AbortSignal }} ctx
   */
  async scan(ctx) {
    /** @type {object[]} */
    const hits = [];
    const { meta } = ctx;

    if (meta.doubleExtension) {
      hits.push({
        engine: "static",
        severity: "medium",
        confidence: 0.6,
        classification: "suspicious",
        name: "DoubleExtension",
        description: "File name hides a second extension (common malware trick).",
        recommendation: "Inspect the real file type before opening. Quarantine if unexpected.",
      });
    }

    for (const pattern of SUSPICIOUS_NAMES) {
      if (pattern.test(meta.name)) {
        hits.push({
          engine: "static",
          severity: "medium",
          confidence: 0.55,
          classification: "suspicious",
          name: "SuspiciousFileName",
          description: "File name matches a common social-engineering pattern.",
          recommendation: "Verify the source of this file before opening it.",
        });
        break;
      }
    }

    if (meta.size > 0 && meta.size <= CONTENT_SCAN_MAX_BYTES) {
      if (ctx.signal?.aborted) {
        return hits;
      }
      try {
        const buf = await fs.promises.readFile(meta.path);
        const text = buf.toString("utf8");
        if (text.includes(EICAR_STRING)) {
          hits.push({
            engine: "static",
            severity: "high",
            confidence: 1,
            classification: "test-signature",
            name: "EICAR-Test-Content",
            description: "File content contains the official EICAR test signature.",
            recommendation: "Harmless test file used to validate antivirus products.",
          });
        }
      } catch {
        // Unreadable files are skipped by this adapter.
      }
    }

    return hits;
  },
};
