import type { ResourceLink } from "../types/todo";

export const RESOURCE_LINKS_MAX = 20;

const KNOWN_HOSTS: [string, string][] = [
  ["docs.google.com", "Google Docs"],
  ["drive.google.com", "Google Drive"],
  ["figma.com", "Figma"],
  ["github.com", "GitHub"],
  ["notion.so", "Notion"],
  ["notion.site", "Notion"],
  ["trello.com", "Trello"],
  ["atlassian.net", "Jira"],
  ["miro.com", "Miro"],
  ["canva.com", "Canva"],
  ["dropbox.com", "Dropbox"],
  ["slack.com", "Slack"],
];

/** Mirrors the repository check so the form can report bad links inline. */
export function normalizeResourceUrl(value: string): string | null {
  const raw = value.trim();
  if (!raw) {
    return null;
  }
  try {
    const url = new URL(/^[a-z][a-z\d+.-]*:\/\//i.test(raw) ? raw : `https://${raw}`);
    return ["http:", "https:"].includes(url.protocol) && url.hostname.includes(".") ? url.href : null;
  } catch {
    return null;
  }
}

export function resourceHost(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

export function resourceLabel(link: ResourceLink): string {
  if (link.label) {
    return link.label;
  }
  const host = resourceHost(link.url);
  if (host === "docs.google.com") {
    if (link.url.includes("/spreadsheets/")) return "Google Sheets";
    if (link.url.includes("/presentation/")) return "Google Slides";
  }
  return KNOWN_HOSTS.find(([known]) => host === known || host.endsWith(`.${known}`))?.[1] ?? host;
}
