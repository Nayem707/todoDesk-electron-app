import fs from "fs";
import path from "path";
import { app } from "electron";

export const SESSION_VERSION = 1;

const DEFAULT_SESSION = {
  version: SESSION_VERSION,
  updatedAt: null,
  view: "todo",
  scroll: {},
  todo: {
    screen: "projects",
    projectId: null,
    listId: null,
    filter: "all",
  },
  webAnalyze: { tool: "webScanner" },
  webScanner: { url: "", pane: "scan" },
  webAudit: { url: "", pane: "audit" },
  traceroute: { url: "", pane: "trace" },
  seoToolkit: { url: "", pane: "sitemap" },
  scanner: { pane: "scan" },
  clipboard: { search: "", filter: "all", sort: "lastCopiedDesc" },
  markdown: { screen: "editor", activeId: null, pane: "edit", draft: "" },
  quiz: { view: "dashboard" },
  assistant: { conversationId: null },
  bgRemove: {
    background: "transparent",
    color: "#ffffff",
    previewMode: "result",
  },
};

/** @type {typeof DEFAULT_SESSION} */
let session = structuredClone(DEFAULT_SESSION);
/** @type {ReturnType<typeof setTimeout> | null} */
let persistTimer = null;
let dirty = false;

function getSessionPath() {
  return path.join(app.getPath("userData"), "app-session.json");
}

function isPlainObject(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

/** One-level merge for known feature buckets; replaces primitives/arrays. */
function mergeSession(base, patch) {
  const next = { ...base };
  for (const [key, value] of Object.entries(patch || {})) {
    if (value === undefined) {
      continue;
    }
    if (isPlainObject(base[key]) && isPlainObject(value)) {
      next[key] = { ...base[key], ...value };
    } else {
      next[key] = value;
    }
  }
  next.version = SESSION_VERSION;
  next.updatedAt = new Date().toISOString();
  return next;
}

function sanitizeLoaded(raw) {
  if (!isPlainObject(raw)) {
    return structuredClone(DEFAULT_SESSION);
  }
  const merged = mergeSession(DEFAULT_SESSION, raw);
  // Drop unknown top-level keys from older/newer shapes that aren't in DEFAULT.
  const allowed = new Set(Object.keys(DEFAULT_SESSION));
  for (const key of Object.keys(merged)) {
    if (!allowed.has(key)) {
      delete merged[key];
    }
  }
  merged.version = SESSION_VERSION;
  return merged;
}

export function loadSession() {
  try {
    const raw = fs.readFileSync(getSessionPath(), "utf8");
    session = sanitizeLoaded(JSON.parse(raw));
  } catch (error) {
    if (error?.code !== "ENOENT") {
      console.error("[session] failed to load", error);
    }
    session = structuredClone(DEFAULT_SESSION);
  }
  dirty = false;
  return getSession();
}

export function getSession() {
  return structuredClone(session);
}

/**
 * @param {Record<string, unknown>} patch
 */
export function patchSession(patch) {
  if (!isPlainObject(patch)) {
    throw new Error("Session patch must be an object.");
  }
  // Never accept secrets if a caller mistakenly sends them.
  const safe = { ...patch };
  delete safe.password;
  delete safe.token;
  delete safe.apiKey;
  delete safe.secret;

  session = mergeSession(session, safe);
  // Cap markdown draft size so the session file stays small.
  if (typeof session.markdown?.draft === "string" && session.markdown.draft.length > 100_000) {
    session.markdown.draft = session.markdown.draft.slice(0, 100_000);
  }
  dirty = true;
  schedulePersist();
  return getSession();
}

function schedulePersist() {
  if (persistTimer) {
    clearTimeout(persistTimer);
  }
  // Debounce disk writes; crashes still keep the last successful write.
  persistTimer = setTimeout(() => {
    persistTimer = null;
    flushSession();
  }, 200);
}

export function flushSession() {
  if (persistTimer) {
    clearTimeout(persistTimer);
    persistTimer = null;
  }
  if (!dirty && fs.existsSync(getSessionPath())) {
    return;
  }
  try {
    const target = getSessionPath();
    fs.mkdirSync(path.dirname(target), { recursive: true });
    const tmp = `${target}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(session, null, 2), "utf8");
    fs.renameSync(tmp, target);
    dirty = false;
  } catch (error) {
    console.error("[session] failed to save", error);
  }
}
