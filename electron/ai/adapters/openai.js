import { AiError } from "../aiErrors.js";
import { guessCapabilities } from "../aiCatalog.js";
import {
  STATUS_TIMEOUT_MS,
  collector,
  jsonLines,
  readJson,
  sendTolerant,
  tokenCount,
  withRequest,
  withSchemaHint,
} from "./http.js";

function headers({ provider, apiKey }) {
  const { organization, project, appTitle } = provider.config;
  return {
    ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}),
    ...(organization ? { "OpenAI-Organization": organization } : {}),
    ...(project ? { "OpenAI-Project": project } : {}),
    ...(provider.type === "openrouter" ? { "X-Title": appTitle || "TodoDesk" } : {}),
  };
}

function toMessage({ role, content, images }) {
  if (!images?.length) {
    return { role, content };
  }
  return {
    role,
    content: [
      { type: "text", text: content },
      ...images.map((image) => ({
        type: "image_url",
        image_url: { url: `data:${image.mimeType};base64,${image.data}` },
      })),
    ],
  };
}

function perMillion(value) {
  const price = Number(value);
  return value !== undefined && value !== null && Number.isFinite(price) && price >= 0 ? price * 1_000_000 : undefined;
}

function describe(model, priced) {
  const modelId = String(model?.id || "");
  const inputs = model?.architecture?.input_modalities;
  let capabilities = guessCapabilities(modelId);
  if (Array.isArray(inputs)) {
    const outputs = model.architecture.output_modalities ?? ["text"];
    capabilities = outputs.includes("text")
      ? [...new Set(["text", ...(inputs.includes("image") ? ["vision"] : []), ...capabilities.filter((c) => c === "coding" || c === "reasoning")])]
      : [];
  }
  // Only OpenRouter documents per-token USD pricing in this shape.
  const inputPrice = priced ? perMillion(model?.pricing?.prompt) : undefined;
  const outputPrice = priced ? perMillion(model?.pricing?.completion) : undefined;
  return {
    modelId,
    displayName: typeof model?.name === "string" ? model.name : modelId,
    capabilities,
    contextWindow: Number(model?.context_length || model?.max_context_length) || null,
    metadata: {
      ownedBy: model?.owned_by || undefined,
      ...(inputPrice !== undefined && outputPrice !== undefined ? { inputPrice, outputPrice } : {}),
    },
  };
}

const usage = (u) => ({
  inputTokens: tokenCount(u?.prompt_tokens),
  outputTokens: tokenCount(u?.completion_tokens),
});

export const openaiAdapter = {
  matches: (listed, wanted) => listed === wanted,

  listModels: (ctx) =>
    withRequest(ctx, { timeoutMs: STATUS_TIMEOUT_MS }, async (send) => {
      if (ctx.provider.type === "openrouter") {
        // OpenRouter's model list is public, so check the key separately.
        await send("/key", { headers: headers(ctx) });
      }
      const body = await readJson(ctx, await send("/models", { headers: headers(ctx) }));
      if (!Array.isArray(body?.data)) {
        throw new AiError("INVALID_ENDPOINT", `${ctx.provider.name} did not answer like an OpenAI-compatible API.`);
      }
      return body.data.map((model) => describe(model, ctx.provider.type === "openrouter"));
    }),

  generate: (ctx, task) =>
    withRequest(ctx, task, async (send) => {
      const stream = Boolean(task.onChunk);
      const { type, config } = ctx.provider;
      const body = {
        model: ctx.model.modelId,
        messages: withSchemaHint(task.messages, task.schema).map(toMessage),
        stream,
        ...(stream && (type === "openai" || type === "openrouter") ? { stream_options: { include_usage: true } } : {}),
        ...(task.temperature !== undefined ? { temperature: task.temperature } : {}),
        ...(config.maxTokens ? { max_tokens: config.maxTokens } : {}),
        ...(task.schema && (type === "openai" || type === "openrouter") ? { response_format: { type: "json_object" } } : {}),
      };
      const response = await sendTolerant(
        (payload) => send("/chat/completions", { method: "POST", headers: headers(ctx), body: payload }),
        body,
        [
          ["temperature", /temperature/i],
          ["response_format", /response_format|json/i],
        ]
      );
      if (!stream) {
        const result = await readJson(ctx, response);
        if (result?.error) {
          throw new AiError("PROVIDER_UNAVAILABLE", `${ctx.provider.name} could not complete the request.`);
        }
        return { content: result?.choices?.[0]?.message?.content, ...usage(result?.usage) };
      }
      const out = collector(task.onChunk);
      let tokens = usage(null);
      for await (const chunk of jsonLines(ctx, response)) {
        if (chunk.error) {
          throw new AiError("PROVIDER_UNAVAILABLE", `${ctx.provider.name} stopped while generating a reply.`);
        }
        out.push(chunk.choices?.[0]?.delta?.content);
        if (chunk.usage) {
          tokens = usage(chunk.usage);
        }
      }
      return { content: out.text, ...tokens };
    }),
};
