import fs from "fs";
import path from "path";
import { pathToFileURL } from "url";
import { createRequire } from "module";
import { MODEL, ensureModel, getModelPath, verifyModelFile } from "./modelManager.js";
import { BgRemoveError } from "./errors.js";

const require = createRequire(import.meta.url);

/** @type {import('onnxruntime-web').InferenceSession | null} */
let session = null;
/** @type {Promise<import('onnxruntime-web').InferenceSession> | null} */
let sessionLoading = null;
/** @type {typeof import('onnxruntime-web') | null} */
let ortModule = null;

function loadOrt() {
  if (ortModule) {
    return ortModule;
  }
  try {
    // WASM backend — avoids fragile native onnxruntime-node DLL loading on Windows/Electron.
    const ort = require("onnxruntime-web");
    const dist = path.dirname(require.resolve("onnxruntime-web"));
    ort.env.wasm.numThreads = 1;
    // Windows needs a file:// base; trailing slash required for ORT asset joins.
    ort.env.wasm.wasmPaths = pathToFileURL(dist.endsWith(path.sep) ? dist : `${dist}${path.sep}`).href;
    ortModule = ort;
    return ort;
  } catch (error) {
    throw new BgRemoveError(
      "ENGINE_UNAVAILABLE",
      `ONNX Runtime (WASM) could not be loaded (${error instanceof Error ? error.message : "unknown error"}).`
    );
  }
}

function loadSharp() {
  try {
    return require("sharp");
  } catch (error) {
    throw new BgRemoveError(
      "ENGINE_UNAVAILABLE",
      `Image processor could not be loaded (${error instanceof Error ? error.message : "unknown error"}).`
    );
  }
}

/**
 * @param {{ emit?: (payload: object) => void, signal?: AbortSignal }} [options]
 */
export async function ensureSession(options = {}) {
  if (session) {
    return session;
  }
  if (sessionLoading) {
    return sessionLoading;
  }
  sessionLoading = (async () => {
    options.emit?.({ phase: "model", step: "checking" });
    if (!verifyModelFile()) {
      await ensureModel({ emit: options.emit, signal: options.signal });
    }
    throwIfAborted(options.signal);
    options.emit?.({ phase: "model", step: "loading" });
    const ort = loadOrt();
    const modelPath = getModelPath();
    const modelBytes = fs.readFileSync(modelPath);
    const next = await ort.InferenceSession.create(modelBytes, {
      executionProviders: ["wasm"],
      graphOptimizationLevel: "all",
    });
    session = next;
    return next;
  })();
  try {
    return await sessionLoading;
  } finally {
    sessionLoading = null;
  }
}

export function disposeSession() {
  session = null;
  sessionLoading = null;
}

/**
 * @param {string} sourcePath
 * @param {string} outputPath
 * @param {{ emit?: (payload: object) => void, signal?: AbortSignal }} [options]
 */
export async function removeBackground(sourcePath, outputPath, options = {}) {
  const sharp = loadSharp();
  const ort = loadOrt();
  throwIfAborted(options.signal);

  options.emit?.({ phase: "process", step: "reading" });
  const meta = await sharp(sourcePath, { failOn: "none" }).rotate().metadata();
  const width = meta.width ?? 0;
  const height = meta.height ?? 0;
  if (!width || !height) {
    throw new BgRemoveError("INVALID_IMAGE", "Could not read image dimensions.");
  }

  throwIfAborted(options.signal);
  options.emit?.({ phase: "process", step: "preparing" });
  const size = MODEL.inputSize;
  const { data: resized } = await sharp(sourcePath, { failOn: "none" })
    .ensureAlpha()
    .rotate()
    .resize(size, size, { fit: "fill" })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const floatData = new Float32Array(3 * size * size);
  // ImageNet-style normalization used by rembg / U²-Net.
  const mean = [0.485, 0.456, 0.406];
  const std = [0.229, 0.224, 0.225];
  for (let i = 0; i < size * size; i += 1) {
    const r = resized[i * 3] / 255;
    const g = resized[i * 3 + 1] / 255;
    const b = resized[i * 3 + 2] / 255;
    floatData[i] = (r - mean[0]) / std[0];
    floatData[size * size + i] = (g - mean[1]) / std[1];
    floatData[2 * size * size + i] = (b - mean[2]) / std[2];
  }

  throwIfAborted(options.signal);
  options.emit?.({ phase: "process", step: "segmenting" });
  const activeSession = await ensureSession(options);
  const inputName = activeSession.inputNames[0];
  const tensor = new ort.Tensor("float32", floatData, [1, 3, size, size]);
  const results = await activeSession.run({ [inputName]: tensor });
  const outputName = activeSession.outputNames[0];
  const output = results[outputName];
  if (!output?.data) {
    throw new BgRemoveError("FAILED", "Model returned an empty mask.");
  }

  throwIfAborted(options.signal);
  options.emit?.({ phase: "process", step: "compositing" });
  const maskSmall = Float32Array.from(output.data);
  let min = Infinity;
  let max = -Infinity;
  for (let i = 0; i < maskSmall.length; i += 1) {
    const v = maskSmall[i];
    if (v < min) min = v;
    if (v > max) max = v;
  }
  const range = max - min || 1;
  const maskBytes = Buffer.alloc(size * size);
  for (let i = 0; i < size * size; i += 1) {
    maskBytes[i] = Math.max(0, Math.min(255, Math.round(((maskSmall[i] - min) / range) * 255)));
  }

  // Keep the mask single-channel; sharp may otherwise expand greyscale to RGB.
  const maskResized = await sharp(maskBytes, {
    raw: { width: size, height: size, channels: 1 },
  })
    .resize(width, height, { fit: "fill", kernel: "lanczos3" })
    .toColourspace("b-w")
    .raw()
    .toBuffer({ resolveWithObject: true });
  const maskFull = extractLuma(maskResized.data, maskResized.info.channels);

  const { data: rgba } = await sharp(sourcePath, { failOn: "none" })
    .ensureAlpha()
    .rotate()
    .raw()
    .toBuffer({ resolveWithObject: true });

  for (let i = 0; i < width * height; i += 1) {
    rgba[i * 4 + 3] = maskFull[i];
  }

  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  await sharp(rgba, { raw: { width, height, channels: 4 } })
    .png()
    .toFile(outputPath);

  options.emit?.({ phase: "process", step: "done" });
  return { width, height, outputPath };
}

/**
 * @param {AbortSignal | undefined} signal
 */
function throwIfAborted(signal) {
  if (signal?.aborted) {
    throw new BgRemoveError("CANCELLED", "Background removal was cancelled.");
  }
}

/**
 * @param {Buffer} data
 * @param {number} channels
 */
function extractLuma(data, channels) {
  if (channels <= 1) {
    return data;
  }
  const pixels = Math.floor(data.length / channels);
  const out = Buffer.alloc(pixels);
  for (let i = 0; i < pixels; i += 1) {
    out[i] = data[i * channels];
  }
  return out;
}
