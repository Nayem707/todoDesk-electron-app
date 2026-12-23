import crypto from "crypto";
import fs from "fs";
import path from "path";
import { app, dialog } from "electron";
import { createRequire } from "module";
import { removeBackground, disposeSession, ensureSession } from "./engine.js";
import { BgRemoveError, toBgRemoveError } from "./errors.js";
import {
  cancelModelDownload,
  ensureModel,
  getModelStatus,
  MODEL,
} from "./modelManager.js";

const require = createRequire(import.meta.url);

const MAX_BYTES = 25 * 1024 * 1024;
const PREVIEW_MAX = 1280;
const ALLOWED_EXT = new Set([".jpg", ".jpeg", ".png", ".webp"]);
const ALLOWED_MIME = new Set(["image/jpeg", "image/png", "image/webp"]);

/** @type {{ requestId: string, controller: AbortController } | null} */
let active = null;

function workDir() {
  return path.join(app.getPath("userData"), "bg-remove", "work");
}

function loadSharp() {
  return require("sharp");
}

export function getStatus() {
  return {
    model: getModelStatus(),
    busy: Boolean(active),
    maxBytes: MAX_BYTES,
    allowedExtensions: [...ALLOWED_EXT],
  };
}

/**
 * @param {{ emit?: (payload: object) => void }} [options]
 */
export async function downloadModel(options = {}) {
  const controller = new AbortController();
  try {
    const status = await ensureModel({
      emit: options.emit,
      signal: controller.signal,
    });
    await ensureSession({ emit: options.emit, signal: controller.signal });
    return status;
  } catch (error) {
    throw error instanceof BgRemoveError
      ? error
      : new BgRemoveError("DOWNLOAD_FAILED", toBgRemoveError(error).message);
  }
}

export function cancelDownload() {
  return cancelModelDownload();
}

/**
 * @param {import('electron').BrowserWindow | null} win
 */
export async function pickImages(win) {
  if (!win) {
    throw new BgRemoveError("NO_WINDOW", "No application window is available.");
  }
  const result = await dialog.showOpenDialog(win, {
    title: "Select image(s)",
    properties: ["openFile", "multiSelections"],
    filters: [
      { name: "Images", extensions: ["jpg", "jpeg", "png", "webp"] },
      { name: "All Files", extensions: ["*"] },
    ],
  });
  if (result.canceled || !result.filePaths.length) {
    return { cancelled: true, images: [] };
  }
  const images = [];
  for (const filePath of result.filePaths.slice(0, 20)) {
    try {
      images.push(await describeImage(filePath));
    } catch (error) {
      images.push({
        path: filePath,
        error: toBgRemoveError(error).message,
      });
    }
  }
  return { cancelled: false, images };
}

/**
 * @param {import('electron').BrowserWindow | null} win
 */
export async function pickBackgroundImage(win) {
  if (!win) {
    throw new BgRemoveError("NO_WINDOW", "No application window is available.");
  }
  const result = await dialog.showOpenDialog(win, {
    title: "Select background image",
    properties: ["openFile"],
    filters: [{ name: "Images", extensions: ["jpg", "jpeg", "png", "webp"] }],
  });
  if (result.canceled || !result.filePaths[0]) {
    return { cancelled: true, image: null };
  }
  return { cancelled: false, image: await describeImage(result.filePaths[0]) };
}

/**
 * Accept a renderer drag/drop payload (base64) into a work file.
 * @param {{ name?: string, mimeType: string, data: string }} input
 */
export async function importDroppedImage(input) {
  if (!input || typeof input.data !== "string" || typeof input.mimeType !== "string") {
    throw new BgRemoveError("INVALID_IMAGE", "Invalid image payload.");
  }
  if (!ALLOWED_MIME.has(input.mimeType)) {
    throw new BgRemoveError("UNSUPPORTED_TYPE", "Use JPG, PNG, or WebP.");
  }
  const buffer = Buffer.from(input.data, "base64");
  if (!buffer.length || buffer.length > MAX_BYTES) {
    throw new BgRemoveError(
      "TOO_LARGE",
      `Image must be under ${Math.round(MAX_BYTES / (1024 * 1024))} MB.`
    );
  }
  const ext =
    input.mimeType === "image/png"
      ? ".png"
      : input.mimeType === "image/webp"
        ? ".webp"
        : ".jpg";
  const id = crypto.randomUUID();
  const dest = path.join(workDir(), `import-${id}${ext}`);
  fs.mkdirSync(workDir(), { recursive: true });
  fs.writeFileSync(dest, buffer);
  return describeImage(dest);
}

/**
 * @param {string} filePath
 */
export async function loadImage(filePath) {
  return describeImage(filePath);
}

/**
 * @param {string} sourcePath
 * @param {{ requestId: string, emit: (payload: object) => void }} options
 */
export async function processImage(sourcePath, { requestId, emit }) {
  if (active) {
    const error = new BgRemoveError(
      "BUSY",
      "Another image is being processed. Wait or cancel it."
    );
    return { result: null, error: { code: error.code, message: error.message } };
  }

  const controller = new AbortController();
  active = { requestId, controller };

  try {
    const source = await describeImage(sourcePath);
    const id = crypto.randomUUID();
    const cutoutPath = path.join(workDir(), `cutout-${id}.png`);
    emit({ requestId, phase: "process", step: "starting", percent: 0 });

    await removeBackground(source.path, cutoutPath, {
      signal: controller.signal,
      emit: (payload) => emit({ requestId, ...payload }),
    });

    const cutout = await describeImage(cutoutPath, { previewMax: PREVIEW_MAX });
    return {
      result: {
        id,
        source,
        cutout,
        modelId: MODEL.id,
      },
      error: null,
    };
  } catch (error) {
    const mapped = toBgRemoveError(error);
    return { result: null, error: mapped };
  } finally {
    if (active?.requestId === requestId) {
      active = null;
    }
  }
}

export function cancelProcess(requestId) {
  if (active && (!requestId || active.requestId === requestId)) {
    active.controller.abort();
    active = null;
    return { cancelled: true };
  }
  return { cancelled: false };
}

/**
 * @param {import('electron').BrowserWindow | null} win
 * @param {{
 *   cutoutPath: string,
 *   background: 'transparent' | 'white' | 'black' | 'color' | 'image',
 *   color?: string,
 *   backgroundImagePath?: string | null,
 *   format: 'png' | 'jpg' | 'webp',
 *   quality?: number,
 *   bgFit?: 'cover' | 'contain' | 'fill',
 *   defaultName?: string,
 * }} input
 */
export async function exportImage(win, input) {
  if (!win) {
    throw new BgRemoveError("NO_WINDOW", "No application window is available.");
  }
  if (!input?.cutoutPath || !fs.existsSync(input.cutoutPath)) {
    throw new BgRemoveError("NOT_FOUND", "Processed image not found. Run remove background again.");
  }

  let format = input.format === "jpg" || input.format === "webp" ? input.format : "png";
  if (format === "jpg" && input.background === "transparent") {
    throw new BgRemoveError(
      "INVALID_EXPORT",
      "JPG cannot keep transparency. Choose a solid or image background, or export PNG/WebP."
    );
  }

  const filters =
    format === "jpg"
      ? [{ name: "JPEG", extensions: ["jpg", "jpeg"] }]
      : format === "webp"
        ? [{ name: "WebP", extensions: ["webp"] }]
        : [{ name: "PNG", extensions: ["png"] }];

  const defaultName =
    typeof input.defaultName === "string" && input.defaultName.trim()
      ? input.defaultName.trim()
      : `background-removed.${format === "jpg" ? "jpg" : format}`;

  const save = await dialog.showSaveDialog(win, {
    title: "Export image",
    defaultPath: defaultName,
    filters,
  });
  if (save.canceled || !save.filePath) {
    return { cancelled: true, path: null };
  }

  const outPath = ensureExtension(save.filePath, format);
  await composeToFile(input.cutoutPath, outPath, {
    background: input.background,
    color: input.color,
    backgroundImagePath: input.backgroundImagePath,
    format,
    quality: input.quality,
    bgFit: input.bgFit,
  });

  return { cancelled: false, path: outPath };
}

/**
 * Preview compose without saving (data URL).
 * @param {{
 *   cutoutPath: string,
 *   background: 'transparent' | 'white' | 'black' | 'color' | 'image',
 *   color?: string,
 *   backgroundImagePath?: string | null,
 *   bgFit?: 'cover' | 'contain' | 'fill',
 * }} input
 */
export async function previewCompose(input) {
  if (!input?.cutoutPath || !fs.existsSync(input.cutoutPath)) {
    throw new BgRemoveError("NOT_FOUND", "Processed image not found.");
  }
  const sharp = loadSharp();
  const buffer = await composeToBuffer(input.cutoutPath, {
    background: input.background,
    color: input.color,
    backgroundImagePath: input.backgroundImagePath,
    format: "png",
    bgFit: input.bgFit,
  });
  const preview = await sharp(buffer)
    .resize({
      width: PREVIEW_MAX,
      height: PREVIEW_MAX,
      fit: "inside",
      withoutEnlargement: true,
    })
    .png()
    .toBuffer();
  return {
    previewDataUrl: `data:image/png;base64,${preview.toString("base64")}`,
  };
}

export function shutdown() {
  if (active) {
    active.controller.abort();
    active = null;
  }
  cancelModelDownload();
  disposeSession();
}

/**
 * @param {string} filePath
 * @param {{ previewMax?: number }} [options]
 */
async function describeImage(filePath, options = {}) {
  const resolved = path.resolve(filePath);
  if (!fs.existsSync(resolved)) {
    throw new BgRemoveError("NOT_FOUND", "Image file not found.");
  }
  const ext = path.extname(resolved).toLowerCase();
  if (!ALLOWED_EXT.has(ext)) {
    throw new BgRemoveError("UNSUPPORTED_TYPE", "Use JPG, PNG, or WebP.");
  }
  const stat = fs.statSync(resolved);
  if (stat.size <= 0 || stat.size > MAX_BYTES) {
    throw new BgRemoveError(
      "TOO_LARGE",
      `Image must be under ${Math.round(MAX_BYTES / (1024 * 1024))} MB.`
    );
  }

  const sharp = loadSharp();
  let meta;
  try {
    meta = await sharp(resolved, { failOn: "none" }).rotate().metadata();
  } catch {
    throw new BgRemoveError("INVALID_IMAGE", "Could not open this image. It may be corrupted.");
  }
  if (!meta.width || !meta.height) {
    throw new BgRemoveError("INVALID_IMAGE", "Could not read image dimensions.");
  }

  const previewMax = options.previewMax ?? PREVIEW_MAX;
  const preview = await sharp(resolved, { failOn: "none" })
    .rotate()
    .resize({
      width: previewMax,
      height: previewMax,
      fit: "inside",
      withoutEnlargement: true,
    })
    .png()
    .toBuffer();

  return {
    path: resolved,
    fileName: path.basename(resolved),
    width: meta.width,
    height: meta.height,
    bytes: stat.size,
    format: meta.format ?? ext.slice(1),
    previewDataUrl: `data:image/png;base64,${preview.toString("base64")}`,
  };
}

/**
 * @param {string} cutoutPath
 * @param {string} outPath
 * @param {object} options
 */
async function composeToFile(cutoutPath, outPath, options) {
  const buffer = await composeToBuffer(cutoutPath, options);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, buffer);
}

/**
 * @param {string} cutoutPath
 * @param {{
 *   background: string,
 *   color?: string,
 *   backgroundImagePath?: string | null,
 *   format: string,
 *   quality?: number,
 *   bgFit?: string,
 * }} options
 */
async function composeToBuffer(cutoutPath, options) {
  const sharp = loadSharp();
  const cutout = sharp(cutoutPath, { failOn: "none" }).ensureAlpha();
  const meta = await cutout.metadata();
  const width = meta.width;
  const height = meta.height;
  if (!width || !height) {
    throw new BgRemoveError("INVALID_IMAGE", "Invalid cutout image.");
  }

  const format = options.format === "jpg" || options.format === "webp" ? options.format : "png";
  const quality =
    typeof options.quality === "number" && options.quality >= 1 && options.quality <= 100
      ? Math.round(options.quality)
      : 92;

  if (options.background === "transparent") {
    if (format === "jpg") {
      throw new BgRemoveError(
        "INVALID_EXPORT",
        "JPG cannot keep transparency. Choose a background or use PNG/WebP."
      );
    }
    let pipeline = sharp(cutoutPath, { failOn: "none" }).ensureAlpha();
    if (format === "webp") {
      return pipeline.webp({ quality }).toBuffer();
    }
    return pipeline.png().toBuffer();
  }

  let background;
  if (options.background === "white") {
    background = { r: 255, g: 255, b: 255, alpha: 1 };
  } else if (options.background === "black") {
    background = { r: 0, g: 0, b: 0, alpha: 1 };
  } else if (options.background === "color") {
    background = parseHexColor(options.color || "#ffffff");
  } else if (options.background === "image") {
    if (!options.backgroundImagePath || !fs.existsSync(options.backgroundImagePath)) {
      throw new BgRemoveError("NOT_FOUND", "Background image not found.");
    }
    const fit =
      options.bgFit === "contain" || options.bgFit === "fill" ? options.bgFit : "cover";
    const bgBuffer = await sharp(options.backgroundImagePath, { failOn: "none" })
      .rotate()
      .resize(width, height, { fit })
      .ensureAlpha()
      .png()
      .toBuffer();
    const composed = await sharp(bgBuffer)
      .composite([{ input: cutoutPath, left: 0, top: 0 }])
      .toBuffer();
    if (format === "jpg") {
      return sharp(composed).flatten({ background: "#ffffff" }).jpeg({ quality }).toBuffer();
    }
    if (format === "webp") {
      return sharp(composed).webp({ quality }).toBuffer();
    }
    return sharp(composed).png().toBuffer();
  } else {
    background = { r: 255, g: 255, b: 255, alpha: 1 };
  }

  const flattened = await sharp(cutoutPath, { failOn: "none" })
    .ensureAlpha()
    .flatten({ background })
    .toBuffer();

  if (format === "jpg") {
    return sharp(flattened).jpeg({ quality }).toBuffer();
  }
  if (format === "webp") {
    return sharp(flattened).webp({ quality }).toBuffer();
  }
  return sharp(flattened).png().toBuffer();
}

/**
 * @param {string} hex
 */
function parseHexColor(hex) {
  const raw = String(hex || "").trim();
  const match = /^#?([0-9a-fA-F]{6})$/.exec(raw);
  if (!match) {
    throw new BgRemoveError("INVALID_COLOR", "Use a hex color like #RRGGBB.");
  }
  const value = match[1];
  return {
    r: parseInt(value.slice(0, 2), 16),
    g: parseInt(value.slice(2, 4), 16),
    b: parseInt(value.slice(4, 6), 16),
    alpha: 1,
  };
}

/**
 * @param {string} filePath
 * @param {string} format
 */
function ensureExtension(filePath, format) {
  const ext = format === "jpg" ? ".jpg" : format === "webp" ? ".webp" : ".png";
  if (path.extname(filePath).toLowerCase() === ext) {
    return filePath;
  }
  if (format === "jpg" && [".jpg", ".jpeg"].includes(path.extname(filePath).toLowerCase())) {
    return filePath;
  }
  return `${filePath}${ext}`;
}
