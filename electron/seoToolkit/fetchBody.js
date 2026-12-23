import zlib from "zlib";
import { safeFetch } from "../webAnalyze/safeFetch.js";
import { strictUrlPolicy } from "../webAnalyze/urlSafety.js";

const MAX_SITEMAP_BYTES = 8_000_000;
const MAX_HTML_BYTES = 400_000;

/**
 * @param {string} url
 * @param {{
 *   signal?: AbortSignal,
 *   timeoutMs?: number,
 *   method?: 'GET' | 'HEAD',
 *   readBody?: boolean,
 *   maxBodyBytes?: number,
 *   followRedirects?: boolean,
 * }} [options]
 */
export async function fetchPublic(url, options = {}) {
  return safeFetch(url, {
    urlPolicy: strictUrlPolicy,
    method: options.method || "GET",
    timeoutMs: options.timeoutMs ?? 8000,
    readBody: options.readBody !== false,
    maxBodyBytes: options.maxBodyBytes ?? MAX_HTML_BYTES,
    followRedirects: options.followRedirects !== false,
    signal: options.signal,
  });
}

export async function fetchSitemapBody(url, options = {}) {
  const result = await fetchPublic(url, {
    ...options,
    readBody: true,
    maxBodyBytes: MAX_SITEMAP_BYTES,
  });
  if (!result.body) {
    return { ...result, text: "" };
  }
  let text = result.body;
  const encoding = String(result.headers?.["content-encoding"] || "").toLowerCase();
  const looksGzip =
    encoding.includes("gzip") ||
    url.endsWith(".gz") ||
    (typeof result.body === "string" && result.body.charCodeAt(0) === 0x1f);
  if (looksGzip) {
    try {
      text = zlib.gunzipSync(Buffer.from(result.body, "binary")).toString("utf8");
    } catch {
      // keep original; parser will fail XML check
    }
  }
  return { ...result, text };
}

export { MAX_HTML_BYTES, MAX_SITEMAP_BYTES };
