import { spawn } from "child_process";
import fs from "fs";
import path from "path";

/**
 * Optional ClamAV CLI adapter. If clamscan is not installed, scan() returns [] and
 * getStatus() reports unavailable — other adapters still run.
 *
 * shortcut: shells out per file; switch to clamd multi-scan when throughput matters.
 */
function resolveClamscan() {
  const candidates =
    process.platform === "win32"
      ? [
          process.env.CLAMSCAN_PATH,
          "C:\\Program Files\\ClamAV\\clamscan.exe",
          "C:\\Program Files (x86)\\ClamAV\\clamscan.exe",
        ]
      : [process.env.CLAMSCAN_PATH, "/usr/bin/clamscan", "/usr/local/bin/clamscan"];
  for (const candidate of candidates) {
    if (candidate && fs.existsSync(candidate)) {
      return candidate;
    }
  }
  return null;
}

function runClamscan(binary, filePath, signal) {
  return new Promise((resolve) => {
    const child = spawn(binary, ["--no-summary", "--infected", filePath], {
      shell: false,
      windowsHide: true,
      stdio: ["ignore", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";
    const onAbort = () => {
      try {
        child.kill();
      } catch {
        // already gone
      }
      resolve({ code: null, stdout, stderr, cancelled: true });
    };
    if (signal?.aborted) {
      onAbort();
      return;
    }
    signal?.addEventListener("abort", onAbort, { once: true });
    child.stdout?.on("data", (chunk) => {
      stdout += chunk.toString("utf8");
    });
    child.stderr?.on("data", (chunk) => {
      stderr += chunk.toString("utf8");
    });
    child.on("error", () => {
      signal?.removeEventListener("abort", onAbort);
      resolve({ code: null, stdout, stderr, cancelled: false });
    });
    child.on("close", (code) => {
      signal?.removeEventListener("abort", onAbort);
      resolve({ code, stdout, stderr, cancelled: false });
    });
  });
}

export const clamavAdapter = {
  id: "clamav",
  label: "ClamAV",

  getStatus() {
    const binary = resolveClamscan();
    return {
      id: "clamav",
      available: Boolean(binary),
      binary: binary ? path.basename(binary) : null,
      message: binary
        ? "ClamAV clamscan found."
        : "ClamAV not installed. Hash and static adapters still run.",
    };
  },

  /**
   * @param {{ meta: { path: string }, signal?: AbortSignal }} ctx
   */
  async scan(ctx) {
    const binary = resolveClamscan();
    if (!binary) {
      return [];
    }
    const result = await runClamscan(binary, ctx.meta.path, ctx.signal);
    if (result.cancelled || result.code === null) {
      return [];
    }
    // clamscan: 0 clean, 1 infected, 2 error
    if (result.code !== 1) {
      return [];
    }
    const line = (result.stdout || result.stderr).split(/\r?\n/).find((row) => /FOUND/i.test(row)) || "";
    const match = /:\s*(.+)\s+FOUND/i.exec(line);
    const signature = match?.[1]?.trim() || "ClamAV.Detection";
    return [
      {
        engine: "clamav",
        severity: "high",
        confidence: 0.9,
        classification: "malware",
        name: signature,
        description: `ClamAV reported: ${signature}`,
        recommendation: "Quarantine or delete this file. Do not open or run it.",
      },
    ];
  },
};
