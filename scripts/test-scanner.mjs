import crypto from "crypto";
import fs from "fs";
import os from "os";
import path from "path";
import { EICAR_SHA256, EICAR_STRING, hashAdapter } from "../electron/scanner/adapters/hashAdapter.js";
import { staticAdapter } from "../electron/scanner/adapters/staticAdapter.js";
import { aggregateVerdict, scanFile } from "../electron/scanner/engine.js";
import { hashFileSha256, sha256Buffer } from "../electron/scanner/hashing.js";
import {
  DEFAULT_SKIP_DIR_NAMES,
  listFilesRecursive,
  MAX_FILES_PER_SCAN,
  normalizeUserPath,
} from "../electron/scanner/pathPolicy.js";

let failures = 0;
function check(name, condition, detail = "") {
  if (condition) {
    console.log(`  ok   ${name}`);
  } else {
    failures += 1;
    console.log(`  FAIL ${name}${detail ? ` — ${detail}` : ""}`);
  }
}

const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "tododesk-scanner-"));

try {
  console.log("\nHashing");
  {
    const cleanPath = path.join(tmpRoot, "clean.txt");
    fs.writeFileSync(cleanPath, "hello scanner");
    const hashed = await hashFileSha256(cleanPath);
    check("sha256 matches crypto", hashed.sha256 === sha256Buffer("hello scanner"));
    check("size reported", hashed.size === Buffer.byteLength("hello scanner"));

    const bigPath = path.join(tmpRoot, "big.bin");
    const chunk = Buffer.alloc(1024 * 256, 7);
    const handle = fs.openSync(bigPath, "w");
    for (let i = 0; i < 20; i += 1) {
      fs.writeSync(handle, chunk);
    }
    fs.closeSync(handle);
    const bigHash = await hashFileSha256(bigPath);
    const expected = crypto.createHash("sha256");
    for (let i = 0; i < 20; i += 1) {
      expected.update(chunk);
    }
    check("streams large files", bigHash.sha256 === expected.digest("hex"));
  }

  console.log("\nEICAR / adapters");
  {
    check(
      "EICAR sha constant stable",
      EICAR_SHA256 === crypto.createHash("sha256").update(EICAR_STRING, "utf8").digest("hex")
    );
    const eicarPath = path.join(tmpRoot, "eicar.com");
    fs.writeFileSync(eicarPath, EICAR_STRING);
    const cleanPath = path.join(tmpRoot, "readme.txt");
    fs.writeFileSync(cleanPath, "harmless readme");

    const eicar = await scanFile(eicarPath, { adapters: [hashAdapter, staticAdapter] });
    check("EICAR verdict threat", eicar.verdict === "threat", eicar.verdict);
    check(
      "EICAR hash detection",
      eicar.detections.some((d) => d.engine === "hash" && d.name === "EICAR-Test-File")
    );
    check(
      "EICAR content detection",
      eicar.detections.some((d) => d.engine === "static" && d.name === "EICAR-Test-Content")
    );

    const clean = await scanFile(cleanPath, { adapters: [hashAdapter, staticAdapter] });
    check("clean file verdict", clean.verdict === "clean");
    check("clean has no detections", clean.detections.length === 0);

    const doublePath = path.join(tmpRoot, "invoice.pdf.exe");
    fs.writeFileSync(doublePath, "not a real exe");
    const suspicious = await scanFile(doublePath, { adapters: [staticAdapter] });
    check("double extension flagged", suspicious.verdict === "suspicious" || suspicious.detections.length > 0);

    check(
      "aggregate clean",
      aggregateVerdict([]).verdict === "clean"
    );
  }

  console.log("\nPath / enumerate");
  {
    const nested = path.join(tmpRoot, "dir", "node_modules", "pkg");
    fs.mkdirSync(nested, { recursive: true });
    fs.writeFileSync(path.join(tmpRoot, "dir", "a.txt"), "a");
    fs.writeFileSync(path.join(nested, "skip-me.txt"), "skip");
    const listed = await listFilesRecursive(path.join(tmpRoot, "dir"), {
      skipDirNames: DEFAULT_SKIP_DIR_NAMES,
    });
    check("skips node_modules", listed.every((p) => !p.includes(`${path.sep}node_modules${path.sep}`)));
    check("finds nested file", listed.some((p) => p.endsWith(`${path.sep}a.txt`)));
    check("normalize resolves", normalizeUserPath(path.join(tmpRoot, ".", "clean.txt")).endsWith("clean.txt"));
    check("MAX_FILES_PER_SCAN is positive", MAX_FILES_PER_SCAN > 0);
  }
} finally {
  fs.rmSync(tmpRoot, { recursive: true, force: true });
}

console.log(failures ? `\n${failures} failure(s)\n` : "\nAll scanner checks passed.\n");
process.exit(failures ? 1 : 0);
