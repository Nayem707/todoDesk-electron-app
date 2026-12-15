import fs from "fs";
import path from "path";
import { ScannerError } from "./errors.js";

const MAX_PATH_LENGTH = 4096;
/** shortcut: deep trees capped so UI stays responsive; raise when utilityProcess workers exist */
export const MAX_SCAN_DEPTH = 20;
export const MAX_FILES_PER_SCAN = 5_000;
export const DEFAULT_SKIP_DIR_NAMES = new Set([
  "node_modules",
  ".git",
  ".svn",
  ".hg",
  "dist",
  "release",
  "__pycache__",
]);

/**
 * @param {unknown} input
 * @returns {string}
 */
export function normalizeUserPath(input) {
  if (typeof input !== "string" || !input.trim()) {
    throw new ScannerError("INVALID_PATH", "Choose a file or folder to scan.");
  }
  const trimmed = input.trim();
  if (trimmed.length > MAX_PATH_LENGTH) {
    throw new ScannerError("INVALID_PATH", "That path is too long.");
  }
  if (trimmed.includes("\0")) {
    throw new ScannerError("INVALID_PATH", "That path is not valid.");
  }
  const resolved = path.resolve(trimmed);
  if (resolved !== path.normalize(resolved)) {
    throw new ScannerError("INVALID_PATH", "That path is not valid.");
  }
  return resolved;
}

/**
 * Ensures `candidate` is the root itself or a descendant of one of `roots`.
 * @param {string} candidate
 * @param {string[]} roots
 */
export function assertUnderRoots(candidate, roots) {
  const resolved = path.resolve(candidate);
  const ok = roots.some((root) => {
    const base = path.resolve(root);
    return resolved === base || resolved.startsWith(base + path.sep);
  });
  if (!ok) {
    throw new ScannerError("INVALID_PATH", "That path is outside the selected scan targets.");
  }
}

/**
 * Recursively list files under a directory with hard caps.
 * @param {string} rootDir
 * @param {{ signal?: AbortSignal, skipDirNames?: Set<string>, onProgress?: (count: number) => void }} [options]
 * @returns {Promise<string[]>}
 */
export async function listFilesRecursive(rootDir, options = {}) {
  const { signal, skipDirNames = DEFAULT_SKIP_DIR_NAMES, onProgress } = options;
  const files = [];
  /** @type {{ dir: string, depth: number }[]} */
  const stack = [{ dir: rootDir, depth: 0 }];

  while (stack.length) {
    if (signal?.aborted) {
      throw new ScannerError("CANCELLED", "The scan was cancelled.");
    }
    const { dir, depth } = stack.pop();
    if (depth > MAX_SCAN_DEPTH) {
      continue;
    }
    let entries;
    try {
      entries = await fs.promises.readdir(dir, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const entry of entries) {
      if (signal?.aborted) {
        throw new ScannerError("CANCELLED", "The scan was cancelled.");
      }
      const full = path.join(dir, entry.name);
      if (entry.isSymbolicLink()) {
        continue;
      }
      if (entry.isDirectory()) {
        if (skipDirNames.has(entry.name.toLowerCase()) || skipDirNames.has(entry.name)) {
          continue;
        }
        stack.push({ dir: full, depth: depth + 1 });
        continue;
      }
      if (!entry.isFile()) {
        continue;
      }
      files.push(full);
      onProgress?.(files.length);
      if (files.length > MAX_FILES_PER_SCAN) {
        throw new ScannerError(
          "TOO_MANY_FILES",
          `This folder has more than ${MAX_FILES_PER_SCAN.toLocaleString()} files. Narrow the selection and try again.`
        );
      }
    }
    // Yield so the UI can process IPC progress events.
    if (files.length % 50 === 0) {
      await new Promise((resolve) => setImmediate(resolve));
    }
  }
  return files;
}
