import { AiError } from "../aiErrors.js";
import { guessCapabilities } from "../aiCatalog.js";
import {
  STATUS_TIMEOUT_MS,
  collector,
  imageResult,
  jsonLines,
  readJson,
  splitSystem,
  tokenCount,
  withImageRequest,
  withRequest,
  withSchemaHint,
} from "./http.js";

const headers = (ctx) => ({ "x-goog-api-key": ctx.apiKey });
const strip = (id) => id.replace(/^models\//, "");

const textOf = (body) =>
  (body?.candidates?.[0]?.content?.parts ?? [])
    .filter((part) => !part.thought && typeof part.text === "string")
    .map((part) => part.text)
    .join("");

const usage = (meta) => ({
  inputTokens: tokenCount(meta?.promptTokenCount),
  outputTokens: tokenCount(meta?.candidatesTokenCount),
});

export const geminiAdapter = {
  matches: (listed, wanted) => strip(listed) === strip(wanted),

  listModels: (ctx) =>
    withRequest(ctx, { timeoutMs: STATUS_TIMEOUT_MS }, async (send) => {
      const body = await readJson(ctx, await send("/models?pageSize=1000", { headers: headers(ctx) }));
      if (!Array.isArray(body?.models)) {
        throw new AiError("INVALID_ENDPOINT", `${ctx.provider.name} did not answer like the Gemini API.`);
      }
      return body.models
        .filter((model) => model.supportedGenerationMethods?.includes("generateContent"))
        .map((model) => {
          const modelId = strip(String(model.name));
          return {
            modelId,
            displayName: model.displayName || modelId,
            capabilities: guessCapabilities(modelId),
            contextWindow: Number(model.inputTokenLimit) || null,
            metadata: {},
          };
        });
    }),

  generateImage: (ctx, task) =>
    withImageRequest(ctx, task, async (send) => {
      const response = await send(`/models/${encodeURIComponent(strip(ctx.model.modelId))}:generateContent`, {
        method: "POST",
        headers: headers(ctx),
        body: {
          contents: [{ role: "user", parts: [{ text: task.messages.at(-1).content }] }],
          generationConfig: { responseModalities: ["TEXT", "IMAGE"] },
        },
      });
      const result = await readJson(ctx, response);
      const parts = result?.candidates?.[0]?.content?.parts ?? [];
      // Thinking models can return draft images first; the last one is final.
      const image = parts.filter((part) => !part.thought && part.inlineData?.data).at(-1)?.inlineData;
      return imageResult(ctx, image?.data, usage(result?.usageMetadata));
    }),

  generate: (ctx, task) =>
    withRequest(ctx, task, async (send) => {
      const stream = Boolean(task.onChunk);
      const { system, turns } = splitSystem(withSchemaHint(task.messages, task.schema));
      const { maxTokens } = ctx.provider.config;
      const body = {
        ...(system ? { systemInstruction: { parts: [{ text: system }] } } : {}),
        contents: turns.map(({ role, content, images }) => ({
          role: role === "assistant" ? "model" : "user",
          parts: [
            { text: content },
            ...(images ?? []).map((image) => ({ inlineData: { mimeType: image.mimeType, data: image.data } })),
          ],
        })),
        generationConfig: {
          ...(task.temperature !== undefined ? { temperature: task.temperature } : {}),
          ...(maxTokens ? { maxOutputTokens: maxTokens } : {}),
          ...(task.schema ? { responseMimeType: "application/json" } : {}),
        },
      };
      const model = `/models/${encodeURIComponent(strip(ctx.model.modelId))}`;
      const response = await send(stream ? `${model}:streamGenerateContent?alt=sse` : `${model}:generateContent`, {
        method: "POST",
        headers: headers(ctx),
        body,
      });
      if (!stream) {
        const result = await readJson(ctx, response);
        return { content: textOf(result), ...usage(result?.usageMetadata) };
      }
      const out = collector(task.onChunk);
      let tokens = usage(null);
      for await (const chunk of jsonLines(ctx, response)) {
        if (chunk.error) {
          throw new AiError("PROVIDER_UNAVAILABLE", `${ctx.provider.name} stopped while generating a reply.`);
        }
        out.push(textOf(chunk));
        if (chunk.usageMetadata) {
          tokens = usage(chunk.usageMetadata);
        }
      }
      return { content: out.text, ...tokens };
    }),
};
