import http from "http";
import { analyzeHeaders } from "../electron/webScanner/analyzers/headers.js";
import { analyzeReputation } from "../electron/webScanner/analyzers/reputation.js";
import { detectTechnology } from "../electron/webScanner/analyzers/technology.js";
import { scoreFindings, makeFinding } from "../electron/webScanner/findings.js";
import { runWebScan } from "../electron/webScanner/scanRunner.js";
import { parseTargetUrl, strictUrlPolicy } from "../electron/webAnalyze/urlSafety.js";

let failures = 0;
function check(name, condition, detail = "") {
  if (condition) {
    console.log(`  ok   ${name}`);
  } else {
    failures += 1;
    console.log(`  FAIL ${name}${detail ? ` — ${detail}` : ""}`);
  }
}

console.log("\nFindings / score");
{
  const crit = makeFinding({
    id: "c",
    category: "t",
    title: "C",
    severity: "critical",
    summary: "x",
  });
  const info = makeFinding({
    id: "i",
    category: "t",
    title: "I",
    severity: "info",
    summary: "y",
  });
  check("info-only scores 100", scoreFindings([info]) === 100);
  check("critical lowers score", scoreFindings([crit, info]) < 50);
  check("empty → null", scoreFindings([]) === null);
}

console.log("\nHeaders / tech / reputation");
{
  const findings = analyzeHeaders(
    { "strict-transport-security": "max-age=100", "content-security-policy": "default-src 'self'" },
    { https: true }
  );
  check("short HSTS is medium", findings.some((f) => f.id === "hdr-hsts" && f.severity === "medium"));
  const tech = detectTechnology({
    headers: { server: "nginx/1.25", "cf-ray": "abc" },
    body: "<html>wp-content</html>",
    finalUrl: "https://blog.example.com/",
  });
  check("detects nginx", tech.some((t) => /nginx/i.test(t.name) && t.confidence === "detected"));
  check("infers wordpress", tech.some((t) => t.name === "WordPress" && t.confidence === "inferred"));
  const rep = analyzeReputation({
    url: new URL("https://secure-login-verify.tk/account"),
    finalUrl: "https://evil.example/phish",
    redirects: ["https://a", "https://b", "https://c", "https://d"],
  });
  check("flags host change", rep.some((f) => f.id === "rep-host-change"));
  check("includes disclaimer", rep.some((f) => f.id === "rep-disclaimer"));
}

console.log("\nURL policy");
{
  let blocked = false;
  try {
    parseTargetUrl("http://127.0.0.1/");
  } catch {
    blocked = true;
  }
  check("blocks loopback URL", blocked);
  await strictUrlPolicy.assertHostAllowed("example.com").then(
    () => check("allows example.com DNS policy call", true),
    () => check("allows example.com DNS policy call", false)
  );
}

console.log("\nLive local scan");
{
  const server = http.createServer((req, res) => {
    if (req.url === "/.env") {
      res.writeHead(200, { "content-type": "text/plain" });
      res.end("SECRET_KEY=test\n");
      return;
    }
    res.writeHead(200, {
      "content-type": "text/html",
      server: "test-httpd",
      "x-content-type-options": "nosniff",
    });
    res.end("<!doctype html><title>Test</title><body>ok</body>");
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();

  // Private IP should be rejected by policy before fetch.
  let rejected = false;
  try {
    await runWebScan(`http://127.0.0.1:${port}/`);
  } catch (error) {
    rejected = error?.code === "UNSUPPORTED_URL" || /private|local/i.test(error?.message || "");
  }
  check("rejects localhost scan", rejected);
  server.close();
}

console.log(failures ? `\n${failures} failure(s)\n` : "\nAll web scanner checks passed.\n");
process.exit(failures ? 1 : 0);
