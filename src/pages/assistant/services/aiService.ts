import type {
  AiConversation,
  AiConversationBundle,
  AiImagePayload,
  AiMode,
  AiSendResult,
  AiSessionActivity,
  AiSessionStats,
  AiStatus,
  AiStreamEvent,
} from "../types/ai";
import { unwrap } from "../../../utils/errors";

function api() {
  if (!window.aiAPI) {
    throw new Error("AI API is unavailable. Restart the application.");
  }
  return window.aiAPI;
}

export const aiService = {
  status: (purpose?: AiMode, fresh?: boolean) => unwrap(api().getStatus(purpose, fresh)),
  visionStatus: (fresh?: boolean) => unwrap(api().getVisionStatus(fresh)),
  getConversations: () => unwrap(api().getConversations()),
  createConversation: () => unwrap(api().createConversation()),
  getConversation: (id: string) => unwrap(api().getConversation(id)),
  getSessionStats: (id: string, purpose?: AiMode) => unwrap(api().getSessionStats(id, purpose)),
  recordActivity: (
    id: string,
    entry: { activityType: "model_changed" | "mode_changed"; oldValue?: string; newValue: string }
  ) => unwrap(api().recordActivity(id, entry)),
  deleteConversation: (id: string) => unwrap(api().deleteConversation(id)),
  getDraft: () => unwrap(api().getDraft()),
  saveDraft: (content: string) => unwrap(api().saveDraft(content)),
  sendMessage: (conversationId: string | null, content: string, purpose?: AiMode, auto?: boolean) =>
    unwrap(api().sendMessage(conversationId, content, purpose, auto)),
  sendImageMessage: (
    conversationId: string | null,
    content: string,
    image: AiImagePayload,
    auto?: boolean
  ) => unwrap(api().sendImageMessage(conversationId, content, image, auto)),
  retry: (conversationId: string, purpose?: AiMode, auto?: boolean) =>
    unwrap(api().retry(conversationId, purpose, auto)),
  onStream: (callback: (event: AiStreamEvent) => void) => api().onStream(callback),
};

export type {
  AiConversation,
  AiConversationBundle,
  AiImagePayload,
  AiSendResult,
  AiSessionActivity,
  AiSessionStats,
  AiStatus,
  AiStreamEvent,
};
