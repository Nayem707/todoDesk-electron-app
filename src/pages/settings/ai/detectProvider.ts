import type { ProviderType } from "./types";

const HOSTS: Record<string, ProviderType> = {
  "api.openai.com": "openai",
  "api.anthropic.com": "anthropic",
  "generativelanguage.googleapis.com": "gemini",
  "openrouter.ai": "openrouter",
};

const KEY_PREFIXES: [string, ProviderType][] = [
  ["sk-ant-", "anthropic"],
  ["sk-or-", "openrouter"],
  ["AIza", "gemini"],
  // A bare "sk-" is shared by several services, so only OpenAI-specific prefixes count.
  ["sk-proj-", "openai"],
  ["sk-svcacct-", "openai"],
  ["sk-admin-", "openai"],
];

const PRIVATE_HOST = /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|\[::1\]$)|\.local$/;

function parse(url: string) {
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === "http:" || parsed.protocol === "https:" ? parsed : null;
  } catch {
    return null;
  }
}

/** Guesses the provider type from a base URL or the shape of an API key. */
export function detectProvider(url: string, apiKey: string): ProviderType | null {
  const key = apiKey.trim();
  const fromKey = KEY_PREFIXES.find(([prefix]) => key.startsWith(prefix))?.[1] ?? null;
  const parsed = parse(url);
  if (!parsed) {
    return url.trim() ? null : fromKey;
  }
  const known = HOSTS[parsed.hostname];
  if (known) {
    return known;
  }
  if (fromKey) {
    return fromKey;
  }
  if (PRIVATE_HOST.test(parsed.hostname)) {
    if (parsed.port === "11434") return "ollama";
    if (parsed.port === "1234") return "lmstudio";
    return "custom_local";
  }
  return "custom_cloud";
}

/** A readable default name for a custom endpoint. */
export function hostName(url: string) {
  return parse(url)?.hostname.replace(/^(api|www)\./, "") ?? "";
}
