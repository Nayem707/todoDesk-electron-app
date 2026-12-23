import crypto from "crypto";
import fs from "fs";
import https from "https";
import http from "http";
import path from "path";
import { app } from "electron";
import { BgRemoveError } from "./errors.js";

/**
 * U²-Net portable (u2netp) — Apache-2.0 (Qin et al.).
 * ONNX export mirrored from rembg (MIT). Not bundled in the installer.
 */
export const MODEL = {
  id: "u2netp",
  fileName: "u2netp.onnx",
  inputSize: 320,
  bytes: 4_574_861,
  sha256: "309c8469258dda742793dce0ebea8e6dd393174f89934733ecc8b14c76f4ddd8",
  url: "https://github.com/danielgatis/rembg/releases/download/v0.0.0/u2netp.onnx",
  license: "Apache-2.0",
  attribution:
    "U²-Net by Xuebin Qin et al. (https://github.com/xuebinqin/U-2-Net). ONNX via rembg.",
};

/** @type {import('https').RequestOptions['headers']} */
const DOWNLOAD_HEADERS = {
  "User-Agent": "TodoDesk-BgRemove/1.0",
  Accept: "*/*",
};

/** @type {{ controller: AbortController } | null} */
let downloadActive = null;

function modelsDir() {
  return path.join(app.getPath("userData"), "bg-remove", "models");
}

export function getModelPath() {
  return path.join(modelsDir(), MODEL.fileName);
}

/**
 * @returns {{
 *   id: string,
 *   ready: boolean,
 *   path: string,
 *   bytes: number,
 *   license: string,
 *   attribution: string,
 *   downloading: boolean,
 * }}
 */
export function getModelStatus() {
  const modelPath = getModelPath();
  let ready = false;
  try {
    if (fs.existsSync(modelPath) && fs.statSync(modelPath).size === MODEL.bytes) {
      ready = true;
    }
  } catch {
    ready = false;
  }
  return {
    id: MODEL.id,
    ready,
    path: modelPath,
    bytes: MODEL.bytes,
    license: MODEL.license,
    attribution: MODEL.attribution,
    downloading: Boolean(downloadActive),
  };
}

/**
 * Verify on-disk model; delete if corrupt.
 * @returns {boolean}
 */
export function verifyModelFile() {
  const modelPath = getModelPath();
  if (!fs.existsSync(modelPath)) {
    return false;
  }
  const stat = fs.statSync(modelPath);
  if (stat.size !== MODEL.bytes) {
    fs.unlinkSync(modelPath);
    return false;
  }
  const hash = crypto.createHash("sha256");
  hash.update(fs.readFileSync(modelPath));
  if (hash.digest("hex") !== MODEL.sha256) {
    fs.unlinkSync(modelPath);
    return false;
  }
  return true;
}

/**
 * @param {{ emit?: (payload: object) => void, signal?: AbortSignal }} [options]
 */
export async function ensureModel(options = {}) {
  const { emit, signal } = options;
  if (verifyModelFile()) {
    emit?.({ phase: "ready", percent: 100 });
    return getModelStatus();
  }

  if (downloadActive) {
    throw new BgRemoveError("BUSY", "A model download is already in progress.");
  }

  fs.mkdirSync(modelsDir(), { recursive: true });
  const target = getModelPath();
  const tmp = `${target}.${process.pid}.part`;

  const controller = new AbortController();
  downloadActive = { controller };
  const onAbort = () => controller.abort();
  signal?.addEventListener("abort", onAbort, { once: true });

  try {
    emit?.({ phase: "downloading", percent: 0, received: 0, total: MODEL.bytes });
    await downloadToFile(MODEL.url, tmp, {
      signal: controller.signal,
      expectedBytes: MODEL.bytes,
      onProgress: (received, total) => {
        const percent = total > 0 ? Math.min(99, Math.round((received / total) * 100)) : 0;
        emit?.({ phase: "downloading", percent, received, total });
      },
    });

    const hash = crypto.createHash("sha256");
    hash.update(fs.readFileSync(tmp));
    const digest = hash.digest("hex");
    if (digest !== MODEL.sha256) {
      fs.unlinkSync(tmp);
      throw new BgRemoveError(
        "MODEL_CORRUPT",
        "Downloaded model failed integrity check. Try again."
      );
    }

    fs.renameSync(tmp, target);
    emit?.({ phase: "ready", percent: 100 });
    return getModelStatus();
  } catch (error) {
    try {
      if (fs.existsSync(tmp)) {
        fs.unlinkSync(tmp);
      }
    } catch {
      /* ignore */
    }
    if (controller.signal.aborted) {
      throw new BgRemoveError("CANCELLED", "Model download was cancelled.");
    }
    throw error;
  } finally {
    signal?.removeEventListener("abort", onAbort);
    downloadActive = null;
  }
}

export function cancelModelDownload() {
  if (downloadActive) {
    downloadActive.controller.abort();
    downloadActive = null;
    return { cancelled: true };
  }
  return { cancelled: false };
}

/**
 * @param {string} url
 * @param {string} dest
 * @param {{ signal: AbortSignal, expectedBytes: number, onProgress: (received: number, total: number) => void }} options
 */
function downloadToFile(url, dest, options, redirects = 0) {
  if (redirects > 5) {
    return Promise.reject(new BgRemoveError("DOWNLOAD_FAILED", "Too many redirects while downloading the model."));
  }
  return new Promise((resolve, reject) => {
    const transport = url.startsWith("https:") ? https : http;
    const req = transport.get(url, { headers: DOWNLOAD_HEADERS }, (res) => {
      if (
        res.statusCode &&
        res.statusCode >= 300 &&
        res.statusCode < 400 &&
        res.headers.location
      ) {
        res.resume();
        downloadToFile(res.headers.location, dest, options, redirects + 1).then(resolve, reject);
        return;
      }
      if (res.statusCode !== 200) {
        res.resume();
        reject(
          new BgRemoveError(
            "DOWNLOAD_FAILED",
            `Model download failed (HTTP ${res.statusCode ?? "unknown"}).`
          )
        );
        return;
      }

      const total = Number(res.headers["content-length"]) || options.expectedBytes;
      let received = 0;
      const out = fs.createWriteStream(dest);
      const onAbort = () => {
        req.destroy();
        out.destroy();
        reject(Object.assign(new Error("aborted"), { name: "AbortError" }));
      };
      options.signal.addEventListener("abort", onAbort, { once: true });

      res.on("data", (chunk) => {
        received += chunk.length;
        options.onProgress(received, total);
      });
      res.pipe(out);
      out.on("finish", () => {
        options.signal.removeEventListener("abort", onAbort);
        out.close(() => resolve());
      });
      out.on("error", (error) => {
        options.signal.removeEventListener("abort", onAbort);
        reject(error);
      });
    });
    req.on("error", reject);
    options.signal.addEventListener(
      "abort",
      () => {
        req.destroy();
        reject(Object.assign(new Error("aborted"), { name: "AbortError" }));
      },
      { once: true }
    );
  });
}
