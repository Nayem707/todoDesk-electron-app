/**
 * @param {any} report
 * @param {'json' | 'csv' | 'pdf'} format
 */
export function exportSeoReport(report, format) {
  if (!report || typeof report !== "object") {
    throw new Error("No report to export.");
  }
  if (format === "csv") {
    return { fileName: fileName(report, "csv"), content: toCsv(report), mime: "text/csv" };
  }
  if (format === "pdf") {
    return { fileName: fileName(report, "pdf"), content: toPdf(report), mime: "application/pdf", binary: true };
  }
  return { fileName: fileName(report, "json"), content: JSON.stringify(report, null, 2), mime: "application/json" };
}

function fileName(report, ext) {
  const host = (() => {
    try {
      return new URL(report.url).hostname;
    } catch {
      return "seo";
    }
  })();
  return `seo-${report.kind || "report"}-${host}.${ext}`;
}

function toCsv(report) {
  const rows = [["severity", "code", "message", "url"]];
  for (const item of report.issues || []) {
    rows.push([item.severity, item.code, item.message, item.url || ""]);
  }
  if (report.pages) {
    rows.push([]);
    rows.push(["url", "status", "title", "description", "canonical", "h1"]);
    for (const page of report.pages) {
      rows.push([
        page.url,
        String(page.status ?? ""),
        page.title || "",
        page.description || "",
        page.canonical || "",
        (page.h1 || []).join(" | "),
      ]);
    }
  }
  if (report.statuses) {
    rows.push([]);
    rows.push(["sitemapUrl", "httpStatus", "error"]);
    for (const row of report.statuses) {
      rows.push([row.url, String(row.status ?? ""), row.error || ""]);
    }
  }
  return rows.map((cols) => cols.map(csvCell).join(",")).join("\n");
}

function csvCell(value) {
  const text = String(value ?? "");
  if (/[",\n]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}

/** Minimal single-page PDF with Helvetica text. Good enough for an audit dump. */
function toPdf(report) {
  const lines = [
    `SEO Toolkit report`,
    `${report.title || report.url}`,
    `Score: ${report.overallScore ?? "n/a"}  Critical: ${report.totals?.critical ?? 0}  Warning: ${report.totals?.warning ?? 0}  Passed: ${report.totals?.passed ?? 0}`,
    "",
    ...(report.issues || []).slice(0, 60).map((item) => `[${item.severity}] ${item.code}: ${item.message}`),
  ].map((line) => pdfEscape(line.slice(0, 110)));

  const content = ["BT", "/F1 11 Tf", "50 780 Td", "14 TL", ...lines.map((line, i) => (i === 0 ? `(${line}) Tj` : `T* (${line}) Tj`)), "ET"].join("\n");
  const objects = [];
  objects.push("1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n");
  objects.push("2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n");
  objects.push("3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj\n");
  objects.push(`4 0 obj << /Length ${Buffer.byteLength(content)} >> stream\n${content}\nendstream endobj\n`);
  objects.push("5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj\n");

  let pdf = "%PDF-1.4\n";
  const offsets = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf));
    pdf += obj;
  }
  const xref = Buffer.byteLength(pdf);
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i += 1) {
    pdf += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer << /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return Buffer.from(pdf, "utf8").toString("base64");
}

function pdfEscape(value) {
  return String(value).replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
}
