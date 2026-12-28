import fs from "fs";
import path from "path";
import { app, safeStorage } from "electron";
import { AiError } from "./aiErrors.js";

/** Provider keys are encrypted with the OS keychain and kept outside SQLite. */
function filePath(providerId) {
  if (!/^[a-f0-9-]{36}$/.test(providerId)) {
    throw new AiError("INVALID_CONFIG", "Invalid provider.");
  }
  return path.join(app.getPath("userData"), "ai-keys", `${providerId}.bin`);
}

function cipher() {
  const weakLinux = process.platform === "linux" && safeStorage.getSelectedStorageBackend?.() === "basic_text";
  if (!safeStorage.isEncryptionAvailable() || weakLinux) {
    throw new AiError("STORAGE_UNAVAILABLE", "Secure storage is not available on this system, so the key was not saved.");
  }
  return safeStorage;
}

export const hasKey = (providerId) => fs.existsSync(filePath(providerId));

export function saveKey(providerId, key) {
  const encrypted = cipher().encryptString(key);
  const target = filePath(providerId);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, encrypted, { mode: 0o600 });
}

export function readKey(providerId) {
  const target = filePath(providerId);
  if (!fs.existsSync(target)) {
    return "";
  }
  try {
    return cipher().decryptString(fs.readFileSync(target));
  } catch {
    throw new AiError("AUTH_FAILED", "The saved key could not be unlocked. Enter it again in AI Settings.");
  }
}

export function deleteKey(providerId) {
  fs.rmSync(filePath(providerId), { force: true });
}
