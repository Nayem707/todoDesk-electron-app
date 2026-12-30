const MAX_TOKENS = { key: "maxTokens", label: "Max output tokens", kind: "number", min: 1, max: 200_000 };

export const PROVIDER_TYPES = [
  {
    type: "ollama",
    label: "Ollama",
    category: "local",
    adapter: "ollama",
    defaultUrl: "http://localhost:11434",
    key: "optional",
    options: [{ key: "keepAlive", label: "Keep model loaded", kind: "text", placeholder: "5m" }],
  },
  {
    type: "lmstudio",
    label: "LM Studio",
    category: "local",
    adapter: "openai",
    defaultUrl: "http://localhost:1234/v1",
    key: "optional",
    options: [MAX_TOKENS],
  },
  {
    type: "custom_local",
    label: "Custom OpenAI-compatible endpoint",
    category: "local",
    adapter: "openai",
    defaultUrl: "http://localhost:8080/v1",
    key: "optional",
    options: [MAX_TOKENS],
  },
  {
    type: "openai",
    label: "OpenAI",
    category: "cloud",
    adapter: "openai",
    defaultUrl: "https://api.openai.com/v1",
    key: "required",
    options: [
      { key: "organization", label: "Organization ID", kind: "text", placeholder: "org-..." },
      { key: "project", label: "Project ID", kind: "text", placeholder: "proj_..." },
    ],
  },
  {
    type: "anthropic",
    label: "Anthropic",
    category: "cloud",
    adapter: "anthropic",
    defaultUrl: "https://api.anthropic.com/v1",
    key: "required",
    options: [{ ...MAX_TOKENS, placeholder: "4096" }],
  },
  {
    type: "gemini",
    label: "Google Gemini",
    category: "cloud",
    adapter: "gemini",
    defaultUrl: "https://generativelanguage.googleapis.com/v1beta",
    key: "required",
    options: [MAX_TOKENS],
  },
  {
    type: "openrouter",
    label: "OpenRouter",
    category: "cloud",
    adapter: "openai",
    defaultUrl: "https://openrouter.ai/api/v1",
    key: "required",
    options: [{ key: "appTitle", label: "App title", kind: "text", placeholder: "TodoDesk" }, MAX_TOKENS],
  },
  {
    type: "custom_cloud",
    label: "Custom OpenAI-compatible API",
    category: "cloud",
    adapter: "openai",
    defaultUrl: "",
    key: "required",
    options: [MAX_TOKENS],
  },
];

export const CAPABILITIES = ["text", "vision", "coding", "reasoning", "image"];

/**
 * A model fits a purpose when it has every `requires` capability and one of `anyOf` (if given).
 * `autoAssign` purposes pick a default model until the user chooses one.
 */
export const PURPOSES = [
  { id: "assistant", label: "General Assistant", description: "Everyday chat in the Assistant.", requires: ["text"] },
  { id: "quiz", label: "Quiz Generation", description: "Writes quiz questions and performance analysis.", requires: ["text"] },
  { id: "vision", label: "Image Understanding", description: "Reads images attached in the Assistant.", requires: ["vision"] },
  {
    id: "coding",
    label: "Coding & Reasoning",
    description: "Coding mode in the Assistant.",
    requires: ["text"],
    anyOf: ["coding", "reasoning"],
  },
  { id: "summarization", label: "Summarization", description: "Summarize mode in the Assistant.", requires: ["text"] },
  { id: "translation", label: "Translation", description: "Translate mode in the Assistant.", requires: ["text"] },
  { id: "image", label: "Image Generation", description: "Creates images in the Assistant.", requires: ["image"], autoAssign: true },
  { id: "writing", label: "Writing", description: "Drafts and polishes text in the Assistant.", requires: ["text"], autoAssign: true },
  { id: "planning", label: "Planning", description: "Builds plans and schedules in the Assistant.", requires: ["text"], autoAssign: true },
  { id: "brainstorming", label: "Brainstorming", description: "Suggests ideas in the Assistant.", requires: ["text"], autoAssign: true },
  { id: "learning", label: "Learning", description: "Explains topics step by step in the Assistant.", requires: ["text"], autoAssign: true },
];

export const providerType = (type) => PROVIDER_TYPES.find((item) => item.type === type) ?? null;
export const purposeById = (id) => PURPOSES.find((item) => item.id === id) ?? null;

export function supportsPurpose(purpose, capabilities) {
  return (
    purpose.requires.every((cap) => capabilities.includes(cap)) &&
    (!purpose.anyOf || purpose.anyOf.some((cap) => capabilities.includes(cap)))
  );
}

/** Best-effort guess for discovered models; users can edit the result. */
export function guessCapabilities(modelId) {
  const id = modelId.toLowerCase();
  if (/dall-e|gpt-image|chatgpt-image|image-gen|nano-banana|gemini.*-image|flux|seedream|stable-diffusion|sdxl|qwen-image|recraft|ideogram/.test(id)) {
    return ["image"];
  }
  if (/embed|whisper|tts|moderation|rerank|transcribe|imagen|veo|sora/.test(id)) {
    return [];
  }
  const caps = ["text"];
  if (/vision|vl\b|vl:|llava|gpt-4o|gpt-4\.1|gpt-5|gemini|claude|pixtral|gemma-?3|llama-?4/.test(id)) {
    caps.push("vision");
  }
  if (/coder|code|gpt-4|gpt-5|claude|gemini/.test(id)) {
    caps.push("coding");
  }
  if (/(^|\/)o[134]\b|reason|r1\b|thinking|gpt-5|claude|gemini-2\.5|gemini-3/.test(id)) {
    caps.push("reasoning");
  }
  return caps;
}
