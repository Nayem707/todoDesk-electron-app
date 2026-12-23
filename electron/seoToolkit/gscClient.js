import crypto from "crypto";
import http from "http";
import { shell } from "electron";
import { clearTokens, getGscPublicStatus, readConfig, readTokens, writeTokens } from "./gscStore.js";

const SCOPES = [
  "https://www.googleapis.com/auth/webmasters",
  "https://www.googleapis.com/auth/webmasters.readonly",
].join(" ");

const AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_URL = "https://oauth2.googleapis.com/token";

export function gscStatus() {
  return getGscPublicStatus();
}

export function disconnectGsc() {
  return clearTokens();
}

/**
 * Desktop OAuth with PKCE + loopback redirect. Tokens stay in the main process.
 */
export async function connectGsc() {
  const { clientId, clientSecret } = readConfig();
  if (!clientId || !clientSecret) {
    throw new Error("Save a Google OAuth client ID and secret first. See docs/SEO_TOOLKIT.md.");
  }

  const verifier = base64url(crypto.randomBytes(32));
  const challenge = base64url(crypto.createHash("sha256").update(verifier).digest());
  const state = base64url(crypto.randomBytes(16));

  const { redirectUri, waitForCode } = await startLoopback(state);
  const auth = new URL(AUTH_URL);
  auth.searchParams.set("client_id", clientId);
  auth.searchParams.set("redirect_uri", redirectUri);
  auth.searchParams.set("response_type", "code");
  auth.searchParams.set("scope", SCOPES);
  auth.searchParams.set("access_type", "offline");
  auth.searchParams.set("prompt", "consent");
  auth.searchParams.set("state", state);
  auth.searchParams.set("code_challenge", challenge);
  auth.searchParams.set("code_challenge_method", "S256");

  await shell.openExternal(auth.toString());
  const code = await waitForCode;
  const tokens = await exchangeToken({
    clientId,
    clientSecret,
    code,
    redirectUri,
    verifier,
  });
  writeTokens({
    ...tokens,
    obtainedAt: Date.now(),
  });
  return getGscPublicStatus();
}

export async function listGscSites() {
  const data = await gscFetch("https://www.googleapis.com/webmasters/v3/sites");
  return (data.siteEntry || []).map((entry) => ({
    siteUrl: entry.siteUrl,
    permissionLevel: entry.permissionLevel,
  }));
}

export async function listGscSitemaps(siteUrl) {
  assertSite(siteUrl);
  const data = await gscFetch(
    `https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(siteUrl)}/sitemaps`
  );
  return data.sitemap || [];
}

export async function submitGscSitemap(siteUrl, feedpath) {
  assertSite(siteUrl);
  if (typeof feedpath !== "string" || !feedpath.trim()) {
    throw new Error("Enter a sitemap URL to submit.");
  }
  await gscFetch(
    `https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(siteUrl)}/sitemaps/${encodeURIComponent(feedpath.trim())}`,
    { method: "PUT" }
  );
  return { ok: true };
}

export async function deleteGscSitemap(siteUrl, feedpath) {
  assertSite(siteUrl);
  if (typeof feedpath !== "string" || !feedpath.trim()) {
    throw new Error("Enter a sitemap URL to delete.");
  }
  await gscFetch(
    `https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(siteUrl)}/sitemaps/${encodeURIComponent(feedpath.trim())}`,
    { method: "DELETE" }
  );
  return { ok: true };
}

export async function inspectGscUrl(siteUrl, inspectionUrl) {
  assertSite(siteUrl);
  if (typeof inspectionUrl !== "string" || !inspectionUrl.trim()) {
    throw new Error("Enter a URL to inspect.");
  }
  return gscFetch("https://searchconsole.googleapis.com/v1/urlInspection/index:inspect", {
    method: "POST",
    body: {
      inspectionUrl: inspectionUrl.trim(),
      siteUrl,
    },
  });
}

export async function gscSearchAnalytics(siteUrl, input = {}) {
  assertSite(siteUrl);
  const end = input.endDate || new Date().toISOString().slice(0, 10);
  const startDate =
    input.startDate ||
    new Date(Date.now() - 28 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  return gscFetch(
    `https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(siteUrl)}/searchAnalytics/query`,
    {
      method: "POST",
      body: {
        startDate,
        endDate: end,
        dimensions: Array.isArray(input.dimensions) ? input.dimensions : ["query"],
        rowLimit: Math.min(Number(input.rowLimit) || 25, 100),
      },
    }
  );
}

async function gscFetch(url, options = {}) {
  const token = await getAccessToken();
  const response = await fetch(url, {
    method: options.method || "GET",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: options.body ? JSON.stringify(options.body) : undefined,
  });
  if (response.status === 204) {
    return {};
  }
  const text = await response.text();
  let data = {};
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = { raw: text };
  }
  if (!response.ok) {
    throw new Error(friendlyGoogleError(response.status, data));
  }
  return data;
}

async function getAccessToken() {
  const tokens = readTokens();
  if (!tokens?.access_token && !tokens?.refresh_token) {
    throw new Error("Connect Google Search Console first.");
  }
  const age = Date.now() - (tokens.obtainedAt || 0);
  const expiresIn = (tokens.expires_in || 3600) * 1000;
  if (tokens.access_token && age < expiresIn - 60_000) {
    return tokens.access_token;
  }
  if (!tokens.refresh_token) {
    throw new Error("Search Console session expired. Connect again.");
  }
  const { clientId, clientSecret } = readConfig();
  const refreshed = await exchangeToken({
    clientId,
    clientSecret,
    refreshToken: tokens.refresh_token,
  });
  writeTokens({
    ...tokens,
    ...refreshed,
    refresh_token: refreshed.refresh_token || tokens.refresh_token,
    obtainedAt: Date.now(),
  });
  return refreshed.access_token;
}

async function exchangeToken({ clientId, clientSecret, code, redirectUri, verifier, refreshToken }) {
  const body = new URLSearchParams();
  body.set("client_id", clientId);
  body.set("client_secret", clientSecret);
  if (refreshToken) {
    body.set("grant_type", "refresh_token");
    body.set("refresh_token", refreshToken);
  } else {
    body.set("grant_type", "authorization_code");
    body.set("code", code);
    body.set("redirect_uri", redirectUri);
    body.set("code_verifier", verifier);
  }
  const response = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });
  const data = await response.json();
  if (!response.ok || !data.access_token) {
    throw new Error(friendlyGoogleError(response.status, data));
  }
  return data;
}

function startLoopback(expectedState) {
  return new Promise((resolve, reject) => {
    const server = http.createServer();
    const timeout = setTimeout(() => {
      server.close();
      reject(new Error("Google sign-in timed out."));
    }, 180_000);

    const waitForCode = new Promise((resolveCode, rejectCode) => {
      server.on("request", (req, res) => {
        try {
          const url = new URL(req.url || "/", "http://127.0.0.1");
          if (url.searchParams.get("state") !== expectedState) {
            res.writeHead(400, { "Content-Type": "text/plain" });
            res.end("Invalid OAuth state.");
            return;
          }
          const error = url.searchParams.get("error");
          const code = url.searchParams.get("code");
          res.writeHead(200, { "Content-Type": "text/html" });
          res.end("<p>You can close this window and return to TodoDesk.</p>");
          clearTimeout(timeout);
          server.close();
          if (error || !code) {
            rejectCode(new Error(error || "Google sign-in was cancelled."));
            return;
          }
          resolveCode(code);
        } catch (err) {
          rejectCode(err);
        }
      });
    });

    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      const port = typeof address === "object" && address ? address.port : 0;
      resolve({ redirectUri: `http://127.0.0.1:${port}`, waitForCode });
    });
    server.on("error", (error) => {
      clearTimeout(timeout);
      reject(error);
    });
  });
}

function friendlyGoogleError(status, data) {
  const message = data?.error?.message || data?.error_description || data?.error || "";
  if (status === 401) return "Google authentication failed. Connect Search Console again.";
  if (status === 403) return message || "Missing Search Console permission or API is disabled.";
  if (status === 429) return "Google API quota exceeded. Try again later.";
  return message || `Google API error (${status}).`;
}

function assertSite(siteUrl) {
  if (typeof siteUrl !== "string" || !siteUrl.trim() || siteUrl.length > 500) {
    throw new Error("Select a Search Console property.");
  }
}

function base64url(buffer) {
  return Buffer.from(buffer)
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}
