/** In-memory draft so navigating away/back restores instantly without a flash. */
export let cachedDraft: string | null = null;
/** Restored conversation; cleared if missing after load. */
export let preferredConversationId: string | null = null;

export function setCachedDraft(value: string | null) {
  cachedDraft = value;
}

export function setPreferredConversationId(id: string | null) {
  preferredConversationId = id;
}

export let autoModel = false;

export function setAutoModel(value: boolean) {
  autoModel = value;
}

export function restoreAssistantSession(input?: { conversationId?: string | null; autoModel?: boolean } | null) {
  autoModel = input?.autoModel === true;
  preferredConversationId =
    input?.conversationId === null || typeof input?.conversationId === "string"
      ? input.conversationId
      : preferredConversationId;
}
