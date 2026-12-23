import { parseTargetUrl } from "../electron/webAnalyze/urlSafety.js";
import { extractHtmlFacts } from "../electron/seoToolkit/htmlExtract.js";
import { exportSeoReport } from "../electron/seoToolkit/reportExport.js";
import { isAllowedByRobots, parseRobotsTxt, robotsBlocksEverything } from "../electron/seoToolkit/robotsTxt.js";
import { parseSitemapXml, validateUrlEntries } from "../electron/seoToolkit/sitemapXml.js";

let failures = 0;
function check(name, condition, detail = "") {
  if (condition) console.log(`  ok   ${name}`);
  else {
    failures += 1;
    console.log(`  FAIL ${name}${detail ? ` — ${detail}` : ""}`);
  }
}

console.log("\nSitemap XML");
{
  const xml = `<?xml version="1.0"?>
  <urlset>
    <url><loc>https://example.com/</loc><changefreq>daily</changefreq><priority>0.8</priority></url>
    <url><loc>https://example.com/</loc></url>
    <url><loc>not-a-url</loc></url>
  </urlset>`;
  const parsed = parseSitemapXml(xml);
  check("urlset kind", parsed.kind === "urlset");
  check("parsed 3 urls", parsed.urls.length === 3, String(parsed.urls.length));
  const issues = validateUrlEntries(parsed.urls);
  check("duplicate flagged", issues.some((item) => item.code === "DUPLICATE_URL"));
  check("invalid url flagged", issues.some((item) => item.code === "INVALID_URL"));
}

{
  const xml = `<sitemapindex>
    <sitemap><loc>https://example.com/sitemap-1.xml</loc></sitemap>
  </sitemapindex>`;
  const parsed = parseSitemapXml(xml);
  check("index kind", parsed.kind === "sitemapindex");
  check("nested loc", parsed.sitemaps[0]?.loc === "https://example.com/sitemap-1.xml");
}

{
  const parsed = parseSitemapXml("<html><body>nope</body></html>");
  check("html rejected", parsed.ok === false);
}

console.log("\nrobots.txt");
{
  const robots = parseRobotsTxt(`
    User-agent: *
    Disallow: /private
    Allow: /private/ok
    Sitemap: https://example.com/sitemap.xml
  `);
  check("sitemap line", robots.sitemaps[0] === "https://example.com/sitemap.xml");
  check("disallow /private", isAllowedByRobots(robots, "https://example.com/private/x") === false);
  check("allow longer prefix", isAllowedByRobots(robots, "https://example.com/private/ok") === true);
  check("other paths allowed", isAllowedByRobots(robots, "https://example.com/about") === true);
  check(
    "block all",
    robotsBlocksEverything(parseRobotsTxt("User-agent: *\nDisallow: /")) === true
  );
}

console.log("\nHTML extract");
{
  const html = `<html><head>
    <title>Hello World Title</title>
    <meta name="description" content="A description">
    <meta name="robots" content="noindex,follow">
    <link rel="canonical" href="/canon">
    <link rel="alternate" hreflang="en" href="https://example.com/en">
    <link rel="alternate" hreflang="bn" href="https://example.com/bn">
  </head><body>
    <h1>Main</h1>
    <a href="/about">About</a>
    <a href="https://other.test/x">Off</a>
  </body></html>`;
  const facts = extractHtmlFacts(html, "https://example.com/");
  check("title", facts.title === "Hello World Title");
  check("description", facts.description === "A description");
  check("h1", facts.h1[0] === "Main");
  check("canonical", facts.canonical === "https://example.com/canon");
  check("noindex", facts.noindex === true);
  check("hreflang", facts.hreflang.length === 2);
  check("links", facts.links.includes("https://example.com/about"));
}

console.log("\nSSRF");
{
  let blocked = false;
  try {
    parseTargetUrl("http://127.0.0.1/");
  } catch {
    blocked = true;
  }
  check("localhost blocked", blocked);
  let privateBlocked = false;
  try {
    parseTargetUrl("http://192.168.0.10/");
  } catch {
    privateBlocked = true;
  }
  check("private IP blocked", privateBlocked);
}

console.log("\nExport");
{
  const report = {
    kind: "sitemap",
    url: "https://example.com/",
    title: "Sitemap scan",
    overallScore: 80,
    totals: { critical: 1, warning: 0, passed: 2 },
    issues: [{ severity: "critical", code: "URL_HTTP", message: "HTTP 404", url: "https://example.com/missing" }],
  };
  const json = exportSeoReport(report, "json");
  const csv = exportSeoReport(report, "csv");
  const pdf = exportSeoReport(report, "pdf");
  check("json export", json.content.includes("URL_HTTP"));
  check("csv export", csv.content.includes("critical,URL_HTTP"));
  check("pdf base64", pdf.binary === true && pdf.content.length > 40);
}

if (failures) {
  console.error(`\n${failures} failure(s)`);
  process.exit(1);
}
console.log("\nseo-toolkit tests ok");
