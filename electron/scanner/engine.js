import { hashAdapter } from "./adapters/hashAdapter.js";
import { staticAdapter } from "./adapters/staticAdapter.js";
import { clamavAdapter } from "./adapters/clamavAdapter.js";
import { buildFileMeta } from "./fileMeta.js";
import { hashFileSha256 } from "./hashing.js";

/** Built-in adapters. Add YARA / VirusTotal here later without changing the orchestrator. */
const ADAPTERS = [hashAdapter, staticAdapter, clamavAdapter];

const SEVERITY_RANK = { low: 1, medium: 2, high: 3, critical: 4 };

export function listAdapterStatuses() {
  return ADAPTERS.map((adapter) => {
    if (typeof adapter.getStatus === "function") {
      return adapter.getStatus();
    }
    return { id: adapter.id, available: true, message: `${adapter.label} ready.` };
  });
}

/**
 * @param {object[]} detections
 */
export function aggregateVerdict(detections) {
  if (!detections.length) {
    return { verdict: "clean", severity: null, threatCount: 0 };
  }
  let worst = "low";
  for (const hit of detections) {
    if ((SEVERITY_RANK[hit.severity] || 0) > (SEVERITY_RANK[worst] || 0)) {
      worst = hit.severity;
    }
  }
  const malicious = detections.some((d) => d.classification === "malware" || d.classification === "test-signature");
  const suspicious = detections.some((d) => d.classification === "suspicious");
  return {
    verdict: malicious ? "threat" : suspicious ? "suspicious" : "threat",
    severity: worst,
    threatCount: detections.length,
  };
}

/**
 * Scan one file through every enabled adapter.
 * @param {string} filePath
 * @param {{ signal?: AbortSignal, adapters?: typeof ADAPTERS }} [options]
 */
export async function scanFile(filePath, { signal, adapters = ADAPTERS } = {}) {
  const hashed = await hashFileSha256(filePath, { signal });
  const meta = buildFileMeta(filePath, hashed);
  /** @type {object[]} */
  const detections = [];

  for (const adapter of adapters) {
    if (signal?.aborted) {
      break;
    }
    try {
      const hits = await adapter.scan({ meta, signal });
      if (Array.isArray(hits) && hits.length) {
        detections.push(...hits);
      }
    } catch (error) {
      detections.push({
        engine: adapter.id,
        severity: "low",
        confidence: 0,
        classification: "engine-error",
        name: `${adapter.id}-error`,
        description: error instanceof Error ? error.message : "Adapter failed.",
        recommendation: "Retry the scan. If this persists, check scanner settings.",
      });
    }
  }

  const summary = aggregateVerdict(detections);
  return {
    ...meta,
    detections,
    verdict: summary.verdict,
    severity: summary.severity,
  };
}
