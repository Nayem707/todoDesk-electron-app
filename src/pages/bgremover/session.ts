import type { BgRemoveBackground, BgRemovePreviewMode } from "./types/bgRemove";

export const bgRemoveUi = {
  background: "transparent" as BgRemoveBackground,
  color: "#ffffff",
  previewMode: "result" as BgRemovePreviewMode,
};

export function restoreBgRemoveSession(input?: {
  background?: string;
  color?: string;
  previewMode?: string;
} | null) {
  if (
    input?.background === "transparent" ||
    input?.background === "white" ||
    input?.background === "black" ||
    input?.background === "color" ||
    input?.background === "image"
  ) {
    bgRemoveUi.background = input.background;
  }
  if (typeof input?.color === "string" && /^#[0-9a-fA-F]{6}$/.test(input.color)) {
    bgRemoveUi.color = input.color;
  }
  if (
    input?.previewMode === "original" ||
    input?.previewMode === "result" ||
    input?.previewMode === "sideBySide" ||
    input?.previewMode === "slider"
  ) {
    bgRemoveUi.previewMode = input.previewMode;
  }
}
