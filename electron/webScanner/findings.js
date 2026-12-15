/**
 * @param {{ id: string, title: string, severity: 'critical'|'high'|'medium'|'low'|'info',
 *   summary: string, evidence?: string | null, recommendation?: string | null, category: string }} input
 */
export function makeFinding(input) {
  return {
    id: input.id,
    category: input.category,
    title: input.title,
    severity: input.severity,
    summary: input.summary,
    evidence: input.evidence ?? null,
    recommendation: input.recommendation ?? null,
  };
}

const WEIGHT = { critical: 0, high: 0.25, medium: 0.55, low: 0.8, info: 1 };

/**
 * Defensible score: weighted average of finding severities; info-only → 100; none → null.
 * @param {{ severity: string }[]} findings
 */
export function scoreFindings(findings) {
  const scored = findings.filter((f) => f.severity !== "info");
  if (!scored.length) {
    return findings.length ? 100 : null;
  }
  let sum = 0;
  let weight = 0;
  for (const f of scored) {
    const w = f.severity === "critical" || f.severity === "high" ? 3 : f.severity === "medium" ? 2 : 1;
    sum += (WEIGHT[f.severity] ?? 0.7) * w;
    weight += w;
  }
  return Math.round((sum / weight) * 100);
}
