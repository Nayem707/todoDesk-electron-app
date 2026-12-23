import fs from "fs";
import path from "path";
import { app, safeStorage } from "electron";

function dir() {
  return path.join(app.getPath("userData"), "seo-toolkit");
}

function configPath() {
  return path.join(dir(), "gsc-config.json");
}

function tokenPath() {
  return path.join(dir(), "gsc-tokens.bin");
}

export function getGscPublicStatus() {
  const config = readConfig();
  const tokens = readTokens();
  return {
    configured: Boolean(config.clientId && config.clientSecret),
    connected: Boolean(tokens?.refresh_token || tokens?.access_token),
    clientIdHint: config.clientId ? `${config.clientId.slice(0, 8)}…` : "",
  };
}

export function saveGscConfig({ clientId, clientSecret }) {
  if (typeof clientId !== "string" || !clientId.trim() || clientId.length > 200) {
    throw new Error("Enter a Google OAuth client ID.");
  }
  if (typeof clientSecret !== "string" || !clientSecret.trim() || clientSecret.length > 200) {
    throw new Error("Enter a Google OAuth client secret.");
  }
  fs.mkdirSync(dir(), { recursive: true });
  fs.writeFileSync(
    configPath(),
    JSON.stringify({ clientId: clientId.trim(), clientSecret: clientSecret.trim() }, null, 2),
    "utf8"
  );
  return getGscPublicStatus();
}

export function readConfig() {
  try {
    const raw = JSON.parse(fs.readFileSync(configPath(), "utf8"));
    return {
      clientId: typeof raw.clientId === "string" ? raw.clientId : "",
      clientSecret: typeof raw.clientSecret === "string" ? raw.clientSecret : "",
    };
  } catch {
    return { clientId: "", clientSecret: "" };
  }
}

export function readTokens() {
  try {
    const buf = fs.readFileSync(tokenPath());
    const json = safeStorage.isEncryptionAvailable()
      ? safeStorage.decryptString(buf)
      : buf.toString("utf8");
    const parsed = JSON.parse(json);
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
}

export function writeTokens(tokens) {
  fs.mkdirSync(dir(), { recursive: true });
  const json = JSON.stringify(tokens);
  const payload = safeStorage.isEncryptionAvailable()
    ? safeStorage.encryptString(json)
    : Buffer.from(json, "utf8");
  fs.writeFileSync(tokenPath(), payload);
}

export function clearTokens() {
  try {
    fs.unlinkSync(tokenPath());
  } catch {
    /* ignore */
  }
  return getGscPublicStatus();
}
