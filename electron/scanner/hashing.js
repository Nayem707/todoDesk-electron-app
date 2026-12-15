import crypto from "crypto";
import fs from "fs";
import { ScannerError } from "./errors.js";

const HASH_CHUNK = 1024 * 1024;

/**
 * Streaming SHA-256. Does not load the whole file into memory.
 * @param {string} filePath
 * @param {{ signal?: AbortSignal }} [options]
 * @returns {Promise<{ sha256: string, size: number }>}
 */
export async function hashFileSha256(filePath, { signal } = {}) {
  const stat = await fs.promises.stat(filePath);
  if (!stat.isFile()) {
    throw new ScannerError("INVALID_PATH", "Only regular files can be hashed.");
  }

  return new Promise((resolve, reject) => {
    const hash = crypto.createHash("sha256");
    const stream = fs.createReadStream(filePath, { highWaterMark: HASH_CHUNK });
    let size = 0;

    const onAbort = () => {
      stream.destroy();
      reject(new ScannerError("CANCELLED", "The scan was cancelled."));
    };
    if (signal?.aborted) {
      onAbort();
      return;
    }
    signal?.addEventListener("abort", onAbort, { once: true });

    stream.on("data", (chunk) => {
      size += chunk.length;
      hash.update(chunk);
    });
    stream.on("error", (error) => {
      signal?.removeEventListener("abort", onAbort);
      reject(error);
    });
    stream.on("end", () => {
      signal?.removeEventListener("abort", onAbort);
      resolve({ sha256: hash.digest("hex"), size });
    });
  });
}

/**
 * @param {Buffer | string} data
 */
export function sha256Buffer(data) {
  return crypto.createHash("sha256").update(data).digest("hex");
}
