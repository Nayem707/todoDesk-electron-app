/**
 * Smoke: download u2netp (if needed), remove BG from a synthetic PNG, assert alpha.
 * Usage: node scripts/test-bg-remove.mjs
 */
import crypto from "crypto";
import fs from "fs";
import https from "https";
import http from "http";
import os from "os";
import path from "path";
import { createRequire } from "module";
import { pathToFileURL } from "url";

const require = createRequire(import.meta.url);
const sharp = require("sharp");
const ort = require("onnxruntime-web");
const dist = path.dirname(require.resolve("onnxruntime-web"));
ort.env.wasm.numThreads = 1;
ort.env.wasm.wasmPaths = pathToFileURL(`${dist}${path.sep}`).href;

const MODEL = {
  fileName: "u2netp.onnx",
  bytes: 4_574_861,
  sha256: "309c8469258dda742793dce0ebea8e6dd393174f89934733ecc8b14c76f4ddd8",
  url: "https://github.com/danielgatis/rembg/releases/download/v0.0.0/u2netp.onnx",
  inputSize: 320,
};

const root = path.join(os.tmpdir(), "tododesk-bg-remove-smoke");
const modelPath = path.join(root, MODEL.fileName);
fs.mkdirSync(root, { recursive: true });

function download(url, dest, redirects = 0) {
  if (redirects > 5) return Promise.reject(new Error("too many redirects"));
  return new Promise((resolve, reject) => {
    const transport = url.startsWith("https:") ? https : http;
    const req = transport.get(
      url,
      { headers: { "User-Agent": "TodoDesk-BgRemove-Smoke/1.0" } },
      (res) => {
        if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          res.resume();
          download(res.headers.location, dest, redirects + 1).then(resolve, reject);
          return;
        }
        if (res.statusCode !== 200) {
          res.resume();
          reject(new Error(`HTTP ${res.statusCode}`));
          return;
        }
        const out = fs.createWriteStream(dest);
        res.pipe(out);
        out.on("finish", () => out.close(resolve));
        out.on("error", reject);
      }
    );
    req.on("error", reject);
  });
}

async function ensureModel() {
  if (fs.existsSync(modelPath) && fs.statSync(modelPath).size === MODEL.bytes) {
    const hash = crypto.createHash("sha256").update(fs.readFileSync(modelPath)).digest("hex");
    if (hash === MODEL.sha256) return;
  }
  console.log("Downloading u2netp.onnx…");
  const tmp = `${modelPath}.part`;
  await download(MODEL.url, tmp);
  const hash = crypto.createHash("sha256").update(fs.readFileSync(tmp)).digest("hex");
  if (hash !== MODEL.sha256) throw new Error(`checksum mismatch: ${hash}`);
  fs.renameSync(tmp, modelPath);
}

async function main() {
  await ensureModel();

  const src = path.join(root, "in.png");
  const out = path.join(root, "out.png");
  // White square on dark background — subject should get higher alpha than corners.
  const size = 256;
  const raw = Buffer.alloc(size * size * 3);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const i = (y * size + x) * 3;
      const inBox = x > 64 && x < 192 && y > 64 && y < 192;
      raw[i] = inBox ? 240 : 20;
      raw[i + 1] = inBox ? 240 : 20;
      raw[i + 2] = inBox ? 240 : 20;
    }
  }
  await sharp(raw, { raw: { width: size, height: size, channels: 3 } }).png().toFile(src);

  const inputSize = MODEL.inputSize;
  const { data: resized } = await sharp(src)
    .resize(inputSize, inputSize, { fit: "fill" })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const floatData = new Float32Array(3 * inputSize * inputSize);
  const mean = [0.485, 0.456, 0.406];
  const std = [0.229, 0.224, 0.225];
  for (let i = 0; i < inputSize * inputSize; i += 1) {
    floatData[i] = (resized[i * 3] / 255 - mean[0]) / std[0];
    floatData[inputSize * inputSize + i] = (resized[i * 3 + 1] / 255 - mean[1]) / std[1];
    floatData[2 * inputSize * inputSize + i] = (resized[i * 3 + 2] / 255 - mean[2]) / std[2];
  }

  const modelBytes = fs.readFileSync(modelPath);
  const session = await ort.InferenceSession.create(modelBytes, {
    executionProviders: ["wasm"],
  });
  const tensor = new ort.Tensor("float32", floatData, [1, 3, inputSize, inputSize]);
  const results = await session.run({ [session.inputNames[0]]: tensor });
  const mask = results[session.outputNames[0]].data;
  let min = Infinity;
  let max = -Infinity;
  for (const v of mask) {
    if (v < min) min = v;
    if (v > max) max = v;
  }
  const range = max - min || 1;
  const maskBytes = Buffer.alloc(inputSize * inputSize);
  for (let i = 0; i < inputSize * inputSize; i += 1) {
    maskBytes[i] = Math.round(((mask[i] - min) / range) * 255);
  }
  const resizedMask = await sharp(maskBytes, {
    raw: { width: inputSize, height: inputSize, channels: 1 },
  })
    .resize(size, size, { fit: "fill" })
    .toColourspace("b-w")
    .raw()
    .toBuffer({ resolveWithObject: true });
  const ch = resizedMask.info.channels || 1;
  const maskFull = Buffer.alloc(size * size);
  for (let i = 0; i < size * size; i += 1) {
    maskFull[i] = resizedMask.data[i * ch];
  }

  const { data: rgba } = await sharp(src).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  for (let i = 0; i < size * size; i += 1) rgba[i * 4 + 3] = maskFull[i];
  await sharp(rgba, { raw: { width: size, height: size, channels: 4 } }).png().toFile(out);

  const center = maskFull[128 * size + 128];
  const corner = maskFull[0];
  console.log({ centerAlpha: center, cornerAlpha: corner, channels: ch, out });
  if (!(center > corner)) {
    throw new Error("Expected center subject alpha > corner background alpha");
  }
  if (!fs.existsSync(src) || fs.statSync(src).size === 0) {
    throw new Error("source missing");
  }
  console.log("bg-remove smoke ok");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
