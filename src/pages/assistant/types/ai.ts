export type AiRole = "user" | "assistant" | "system";

export interface AiMessage {
  id?: string;
  conversationId?: string;
  role: AiRole;
  content: string;
  createdAt?: string;
  imagePath?: string | null;
  imageMime?: string | null;
  imageUrl?: string | null;
  imageMissing?: boolean;
}

export interface AiConversation {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
}

export type AiMode =
  | "assistant"
  | "coding"
  | "summarization"
  | "translation"
  | "image"
  | "writing"
  | "planning"
  | "brainstorming"
  | "learning";

export interface AiStatus {
  available: boolean;
  modelReady: boolean;
  model: string;
  provider?: string;
  message: string;
  modes?: { id: AiMode; label: string }[];
  persistConversations?: boolean;
}

export interface AiImagePayload {
  mimeType: string;
  data: string;
  name?: string;
}

export const AUTO_MODEL = "auto";

export interface AiSendResult {
  failed?: boolean;
  model?: string;
  error?: string;
  requestId?: string;
  conversationId?: string;
  conversation?: AiConversation;
  userMessage?: AiMessage;
  assistantMessage?: AiMessage;
  messages?: AiMessage[];
}

export interface AiConversationBundle {
  conversation: AiConversation;
  messages: AiMessage[];
}

export interface AiSessionRequest {
  id: string;
  purpose: string;
  providerName: string;
  modelName: string;
  success: boolean;
  errorCode: string | null;
  durationMs: number;
  inputTokens: number | null;
  outputTokens: number | null;
  createdAt: string;
}

export type AiActivityType =
  | "chat_created"
  | "message_sent"
  | "image_sent"
  | "reply_received"
  | "request_failed"
  | "retry"
  | "model_changed"
  | "mode_changed";

export interface AiSessionActivity {
  id: string;
  conversationId: string;
  activityType: AiActivityType;
  oldValue: string | null;
  newValue: string | null;
  description: string;
  createdAt: string;
  tokenCount?: number | null;
  inputTokens?: number | null;
  outputTokens?: number | null;
}

export interface AiSessionStats {
  conversationId: string;
  model: string;
  contextWindow: number | null;
  context: {
    estimatedTokens: number;
    instructionTokens: number;
    conversationTokens: number;
    messageCount: number;
    omittedMessages: number;
  };
  messages: {
    total: number;
    user: number;
    assistant: number;
  };
  totals: {
    requests: number;
    succeeded: number;
    failed: number;
    inputTokens: number | null;
    outputTokens: number | null;
    tokenRequests: number;
    averageMs: number | null;
  };
  lastRequest: AiSessionRequest | null;
  requests: AiSessionRequest[];
  models: {
    modelName: string;
    requests: number;
    succeeded: number;
    failed: number;
    inputTokens: number | null;
    outputTokens: number | null;
  }[];
  activities: AiSessionActivity[];
}

export type AiStreamPhase = "ready" | "chunk" | "status" | "done" | "error";

export interface AiStreamEvent {
  requestId: string;
  phase: AiStreamPhase;
  conversationId: string;
  conversation?: AiConversation;
  userMessage?: AiMessage;
  assistantMessage?: AiMessage;
  messages?: AiMessage[];
  delta?: string;
  content?: string;
  error?: string;
  notice?: string;
  analyzing?: boolean;
}
