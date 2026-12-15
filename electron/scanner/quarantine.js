import crypto from "crypto";
import fs from "fs";
import path from "path";
import { app } from "electron";
import { ScannerError } from "./errors.js";
import { normalizeUserPath } from "./pathPolicy.js";

export function getQuarantineRoot() {
  const root = path.join(app.getPath("userData"), "quarantine");
  fs.mkdirSync(root, { recursive: true });
  return root;
}

/**
 * @param {string} absolutePath
 */
export function assertNotQuarantinePath(absolutePath) {
  const quarantine = path.resolve(getQuarantineRoot());
  const target = path.resolve(absolutePath);
  if (target === quarantine || target.startsWith(quarantine + path.sep)) {
    throw new ScannerError("INVALID_PATH", "Quarantine files cannot be scanned or restored this way.");
  }
}

/**
 * Moves a file into quarantine. Original path is stored in metadata (caller persists DB row).
 * @param {string} sourcePath
 * @param {{ sha256?: string }} [meta]
 */
export async function quarantineFile(sourcePath, meta = {}) {
  const source = normalizeUserPath(sourcePath);
  assertNotQuarantinePath(source);

  let stat;
  try {
    stat = await fs.promises.stat(source);
  } catch {
    throw new ScannerError("NOT_FOUND", "That file no longer exists.");
  }
  if (!stat.isFile()) {
    throw new ScannerError("INVALID_PATH", "Only files can be quarantined.");
  }

  const id = crypto.randomUUID();
  const storedName = `${id}.bin`;
  const dest = path.join(getQuarantineRoot(), storedName);

  await fs.promises.rename(source, dest).catch(async (error) => {
    // Cross-device move fallback.
    if (error && (error.code === "EXDEV" || error.code === "EPERM")) {
      await fs.promises.copyFile(source, dest);
      await fs.promises.unlink(source);
      return;
    }
    throw error;
  });

  // Best-effort: strip execute bits on POSIX so a restore is required before running.
  if (process.platform !== "win32") {
    try {
      await fs.promises.chmod(dest, 0o600);
    } catch {
      // ignore
    }
  }

  return {
    id,
    originalPath: source,
    storedName,
    storedPath: dest,
    sha256: meta.sha256 ?? null,
    size: stat.size,
    quarantinedAt: new Date().toISOString(),
  };
}

/**
 * @param {string} storedName
 * @param {string} originalPath
 */
export async function restoreQuarantinedFile(storedName, originalPath) {
  const name = path.basename(String(storedName || ""));
  if (!/^[a-f0-9-]{36}\.bin$/i.test(name)) {
    throw new ScannerError("INVALID_PATH", "Invalid quarantine reference.");
  }
  const dest = normalizeUserPath(originalPath);
  assertNotQuarantinePath(dest);

  const source = path.join(getQuarantineRoot(), name);
  if (!fs.existsSync(source)) {
    throw new ScannerError("NOT_FOUND", "Quarantined file is missing.");
  }
  if (fs.existsSync(dest)) {
    throw new ScannerError("TARGET_EXISTS", "A file already exists at the restore location.");
  }
  await fs.promises.mkdir(path.dirname(dest), { recursive: true });
  await fs.promises.rename(source, dest).catch(async (error) => {
    if (error && (error.code === "EXDEV" || error.code === "EPERM")) {
      await fs.promises.copyFile(source, dest);
      await fs.promises.unlink(source);
      return;
    }
    throw error;
  });
  return { restoredPath: dest };
}

/**
 * @param {string} storedName
 */
export async function deleteQuarantinedFile(storedName) {
  const name = path.basename(String(storedName || ""));
  if (!/^[a-f0-9-]{36}\.bin$/i.test(name)) {
    throw new ScannerError("INVALID_PATH", "Invalid quarantine reference.");
  }
  const target = path.join(getQuarantineRoot(), name);
  if (fs.existsSync(target)) {
    await fs.promises.unlink(target);
  }
  return { deleted: true };
}
