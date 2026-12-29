import type { AiMessage, AiStatus } from "../types/ai";

export const MAX_IMAGE_BYTES = 12 * 1024 * 1024;
export const ACCEPTED_IMAGE_TYPES = new Set(["image/png", "image/jpeg", "image/jpg", "image/webp", "image/gif"]);
export const IMAGE_ACCEPT = "image/png,image/jpeg,image/webp,image/gif,.png,.jpg,.jpeg,.webp,.gif";

export type PendingImage = { name: string; mimeType: string; previewUrl: string; data: string };

export const messageKey = (message: AiMessage) =>
  message.id ?? `${message.role}-${message.createdAt}-${message.content.slice(0, 24)}`;

export function readImage(file: File) {
  return new Promise<PendingImage>((resolve, reject) => {
    const mime = file.type === "image/jpg" ? "image/jpeg" : file.type;
    if (!ACCEPTED_IMAGE_TYPES.has(mime) && !ACCEPTED_IMAGE_TYPES.has(file.type)) {
      reject(new Error("Unsupported image format. Use PNG, JPG, WEBP, or GIF."));
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      reject(new Error("Image is too large. Use a file under 12 MB."));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || "");
      const data = result.split(",")[1];
      if (!result.startsWith("data:") || !data) {
        reject(new Error("Image conversion failed."));
        return;
      }
      resolve({ name: file.name || "image", mimeType: mime || "image/png", previewUrl: result, data });
    };
    reader.onerror = () => reject(new Error("Image conversion failed."));
    reader.readAsDataURL(file);
  });
}

export function resizeDraft(el: HTMLTextAreaElement | null) {
  if (!el) {
    return;
  }
  const styles = window.getComputedStyle(el);
  const lineHeight = Number.parseFloat(styles.lineHeight) || 20;
  const padding =
    (Number.parseFloat(styles.paddingTop) || 0) +
    (Number.parseFloat(styles.paddingBottom) || 0) +
    (Number.parseFloat(styles.borderTopWidth) || 0) +
    (Number.parseFloat(styles.borderBottomWidth) || 0);
  const minHeight = lineHeight + padding;
  const maxHeight = lineHeight * 8 + padding;
  el.style.height = "0px";
  el.style.height = `${Math.min(maxHeight, Math.max(minHeight, el.scrollHeight))}px`;
  el.style.overflowY = el.scrollHeight > maxHeight + 1 ? "auto" : "hidden";
}

export type AiNavState = "checking" | "active" | "offline" | "missing";

export function navState(checking: boolean, status: AiStatus | null): AiNavState {
  if (checking && !status) {
    return "checking";
  }
  if (!status?.available) {
    return "offline";
  }
  return status.modelReady ? "active" : "missing";
}

export const offlineStatus = (message: string): AiStatus => ({
  available: false,
  modelReady: false,
  model: "",
  message,
});

export function sameStatus(current: AiStatus | null, next: AiStatus) {
  return (
    current !== null &&
    current.available === next.available &&
    current.modelReady === next.modelReady &&
    current.model === next.model &&
    current.provider === next.provider &&
    current.message === next.message &&
    current.persistConversations === next.persistConversations &&
    JSON.stringify(current.modes ?? []) === JSON.stringify(next.modes ?? [])
  );
}
