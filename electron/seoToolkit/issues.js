/**
 * @param {'critical' | 'warning' | 'pass'} severity
 * @param {string} code
 * @param {string} message
 * @param {string} [url]
 */
export function issue(severity, code, message, url = "") {
  return { severity, code, message, url };
}

export function summarizeIssues(issues) {
  return {
    critical: issues.filter((item) => item.severity === "critical").length,
    warning: issues.filter((item) => item.severity === "warning").length,
    passed: issues.filter((item) => item.severity === "pass").length,
  };
}

export function scoreFromCounts(counts, totalChecks) {
  if (!totalChecks) return null;
  const passed = Math.max(0, totalChecks - counts.critical - counts.warning);
  return Math.round((passed / totalChecks) * 100);
}
