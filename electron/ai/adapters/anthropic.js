import { AiError } from "../aiErrors.js";
import { guessCapabilities } from "../aiCatalog.js";
import {
  STATUS_TIMEOUT_MS,
  collector,
  jsonLines,
  readJson,
  sendTolerant,
  splitSystem,
  tokenCount,
  withRequest,
  withSchemaHint,
} from "./http.js";

const headers = (ctx) => ({ "x-api-key": ctx.apiKey, "anthropic-version": "2023-06-01" });

function toMessage({ role, content, images }) {
  if (!images?.length) {
    return { role, content };
  }
  return {
    role,
    content: [
      ...images.map((image) => ({
        type: "image",
        source: { type: "base64", media_type: image.mimeType, data: image.data },
      })),
      { type: "text", text: content },
    ],
  };
}

export const anthropicAdapter = {
  matches: (listed, wanted) => listed === wanted,

  listModels: (ctx) =>
    withRequest(ctx, { timeoutMs: STATUS_TIMEOUT_MS }, async (send) => {
      const body = await readJson(ctx, await send("/models?limit=1000", { headers: headers(ctx) }));
      if (!Array.isArray(body?.data)) {
        throw new AiError("INVALID_ENDPOINT", `${ctx.provider.name} did not answer like the Anthropic API.`);
      }
      return body.data.map((model) => ({
        modelId: String(model.id),
        displayName: model.display_name || String(model.id),
        capabilities: guessCapabilities(String(model.id)),
        contextWindow: Number(model.max_input_tokens) || null,
        metadata: {},
      }));
    }),

  generate: (ctx, task) =>
    withRequest(ctx, task, async (send) => {
      const stream = Boolean(task.onChunk);
      const { system, turns } = splitSystem(withSchemaHint(task.messages, task.schema));
      const body = {
        model: ctx.model.modelId,
        max_tokens: ctx.provider.config.maxTokens || 4096,
        ...(system ? { system } : {}),
        messages: turns.map(toMessage),
        stream,
        ...(task.temperature !== undefined ? { temperature: task.temperature } : {}),
      };
      const response = await sendTolerant(
        (payload) => send("/messages", { method: "POST", headers: headers(ctx), body: payload }),
        body,
        [["temperature", /temperature/i]]
      );
      if (!stream) {
        const result = await readJson(ctx, response);
        const content = (result?.content ?? [])
          .filter((block) => block.type === "text")
          .map((block) => block.text)
          .join("");
        return {
          content,
          inputTokens: tokenCount(result?.usage?.input_tokens),
          outputTokens: tokenCount(result?.usage?.output_tokens),
        };
      }
      const out = collector(task.onChunk);
      let inputTokens = null;
      let outputTokens = null;
      for await (const event of jsonLines(ctx, response)) {
        if (event.type === "error") {
          throw new AiError("PROVIDER_UNAVAILABLE", `${ctx.provider.name} stopped while generating a reply.`);
        }
        if (event.type === "message_start") {
          inputTokens = tokenCount(event.message?.usage?.input_tokens);
        } else if (event.type === "content_block_delta" && event.delta?.type === "text_delta") {
          out.push(event.delta.text);
        } else if (event.type === "message_delta") {
          outputTokens = tokenCount(event.usage?.output_tokens);
        }
      }
      return { content: out.text, inputTokens, outputTokens };
    }),
};
