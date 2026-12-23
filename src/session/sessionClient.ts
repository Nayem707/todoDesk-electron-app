import { isAppView } from "../navigation/views";
import type { AppSession, SessionPatch } from "../types/session";
import type { AppView } from "../types/app";
import { unwrap } from "../utils/errors";

export { isAppView as isValidView };

let cache: AppSession | null = null;
/** Blocks writes until App has finished applying the loaded session. */
let allowPersist = false;
let patchSeq = 0;

function api() {
  if (!window.sessionAPI) {
    throw new Error("Session API is unavailable. Restart the application.");
  }
  return window.sessionAPI;
}

export async function loadAppSession(): Promise<AppSession> {
  const session = await unwrap(api().get());
  cache = session;
  return session;
}

export function getCachedSession(): AppSession | null {
  return cache;
}

export function enableSessionPersistence() {
  allowPersist = true;
}

/**
 * Merge a patch into the cached session and persist (main process debounces disk).
 * No-ops until enableSessionPersistence() so startup defaults don't overwrite.
 */
export function patchAppSession(patch: SessionPatch) {
  if (!allowPersist || !cache) {
    return;
  }
  const next = { ...cache };
  for (const [key, value] of Object.entries(patch)) {
    if (value === undefined) {
      continue;
    }
    const current = next[key as keyof AppSession];
    if (
      current &&
      typeof current === "object" &&
      !Array.isArray(current) &&
      value &&
      typeof value === "object" &&
      !Array.isArray(value)
    ) {
      // @ts-expect-error dynamic merge of session buckets
      next[key] = { ...current, ...value };
    } else {
      // @ts-expect-error dynamic assign
      next[key] = value;
    }
  }
  cache = next;
  const seq = ++patchSeq;
  void api()
    .patch(patch)
    .then((result) => {
      if (seq !== patchSeq) {
        return;
      }
      if (result?.ok && result.data) {
        cache = result.data;
      }
    })
    .catch((error) => {
      console.error("[session] patch failed", error);
    });
}

export function patchScroll(view: AppView, scrollTop: number) {
  patchAppSession({ scroll: { ...cache?.scroll, [view]: Math.max(0, Math.round(scrollTop)) } });
}
