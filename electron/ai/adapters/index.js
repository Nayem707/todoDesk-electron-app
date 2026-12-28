import { providerType } from "../aiCatalog.js";
import { anthropicAdapter } from "./anthropic.js";
import { geminiAdapter } from "./gemini.js";
import { ollamaAdapter } from "./ollama.js";
import { openaiAdapter } from "./openai.js";

const ADAPTERS = {
  ollama: ollamaAdapter,
  openai: openaiAdapter,
  anthropic: anthropicAdapter,
  gemini: geminiAdapter,
};

export const adapterFor = (provider) => ADAPTERS[providerType(provider.type).adapter];
