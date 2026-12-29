import type { IpcResult } from "../../../types/app";

export type ProviderType =
  | "ollama"
  | "lmstudio"
  | "custom_local"
  | "openai"
  | "anthropic"
  | "gemini"
  | "openrouter"
  | "custom_cloud";

export type Capability = "text" | "vision" | "coding" | "reasoning";

export type PurposeId = "assistant" | "quiz" | "vision" | "coding" | "summarization" | "translation";

export interface ProviderOption {
  key: string;
  label: string;
  kind: "text" | "number";
  placeholder?: string;
  min?: number;
  max?: number;
}

export interface ProviderTypeInfo {
  type: ProviderType;
  label: string;
  category: "local" | "cloud";
  defaultUrl: string;
  key: "optional" | "required";
  options: ProviderOption[];
}

export type ProviderConfig = Record<string, string | number>;

export interface AiProvider {
  id: string;
  name: string;
  type: ProviderType;
  baseUrl: string;
  enabled: boolean;
  config: ProviderConfig;
  status: "unknown" | "connected" | "error";
  statusMessage: string;
  checkedAt: string | null;
  hasApiKey: boolean;
}

export interface ProviderInput {
  id?: string;
  name?: string;
  type?: ProviderType;
  baseUrl?: string;
  enabled?: boolean;
  config?: ProviderConfig;
  apiKey?: string;
  clearApiKey?: boolean;
}

export interface ModelMetadata {
  family?: string;
  parameterSize?: string;
  sizeBytes?: number;
  ownedBy?: string;
  inputPrice?: number;
  outputPrice?: number;
}

export interface DiscoveredModel {
  modelId: string;
  displayName: string;
  capabilities: Capability[];
  contextWindow: number | null;
  metadata: ModelMetadata;
}

export interface AiModel extends DiscoveredModel {
  id: string;
  providerId: string;
  enabled: boolean;
  availability: "unknown" | "available" | "unavailable";
}

export interface ModelInput {
  id?: string;
  providerId?: string;
  modelId?: string;
  displayName?: string;
  capabilities?: Capability[];
  enabled?: boolean;
  contextWindow?: number | null;
  metadata?: { inputPrice?: number | null; outputPrice?: number | null };
}

export interface Assignment {
  purpose: PurposeId;
  primaryModelId: string | null;
  fallbackModelId: string | null;
  enabled: boolean;
}

export interface Purpose {
  id: PurposeId;
  label: string;
  description: string;
  requires: Capability[];
  anyOf: Capability[];
  assignment: Assignment;
}

export interface AiPreferences {
  autoFallback: boolean;
  timeoutSeconds: number;
  retryAttempts: number;
  streaming: boolean;
  persistConversations: boolean;
  errorHandling: "detailed" | "concise";
}

export interface AiConfigSnapshot {
  providerTypes: ProviderTypeInfo[];
  capabilities: Capability[];
  purposes: Purpose[];
  providers: AiProvider[];
  models: AiModel[];
  preferences: AiPreferences;
}

export interface ProviderTestResult {
  connected: boolean;
  code: string | null;
  message: string;
  modelCount: number;
}

export interface ModelTestResult {
  ok: boolean;
  code: string | null;
  message: string;
  durationMs: number;
}

export interface AiUsage {
  total: number;
  succeeded: number;
  failed: number;
  averageMs: number | null;
  inputTokens: number | null;
  outputTokens: number | null;
  tokenRequests: number;
  costUsd: number | null;
  costRequests: number;
  byModel: {
    providerName: string;
    modelName: string;
    total: number;
    succeeded: number;
    averageMs: number;
    inputTokens: number | null;
    outputTokens: number | null;
    costUsd: number | null;
  }[];
  fallbacks: {
    id: string;
    purpose: PurposeId;
    from: string;
    to: string;
    reason: string;
    success: boolean;
    createdAt: string;
  }[];
  events: {
    createdAt: string;
    providerName: string;
    modelName: string;
    success: boolean;
    durationMs: number;
    inputTokens: number | null;
    outputTokens: number | null;
    costUsd: number | null;
  }[];
}

export interface AiConfigAPI {
  get: () => Promise<IpcResult<AiConfigSnapshot>>;
  saveProvider: (input: ProviderInput) => Promise<IpcResult<AiProvider>>;
  deleteProvider: (id: string) => Promise<IpcResult<{ id: string }>>;
  testProvider: (id: string) => Promise<IpcResult<ProviderTestResult>>;
  previewModels: (input: ProviderInput) => Promise<IpcResult<DiscoveredModel[]>>;
  discoverModels: (id: string) => Promise<IpcResult<DiscoveredModel[]>>;
  addDiscovered: (id: string, modelIds: string[]) => Promise<IpcResult<AiModel[]>>;
  saveModel: (input: ModelInput) => Promise<IpcResult<AiModel>>;
  deleteModel: (id: string) => Promise<IpcResult<{ id: string }>>;
  testModel: (id: string) => Promise<IpcResult<ModelTestResult>>;
  saveAssignment: (purpose: PurposeId, input: Partial<Assignment>) => Promise<IpcResult<Assignment>>;
  savePreferences: (input: Partial<AiPreferences>) => Promise<IpcResult<AiPreferences>>;
  getUsage: () => Promise<IpcResult<AiUsage>>;
  clearUsage: () => Promise<IpcResult<{ cleared: boolean }>>;
}
