import { AiError } from "../aiErrors.js";
import { guessCapabilities } from "../aiCatalog.js";
import { isOllamaInstalled } from "../ollamaProvider.js";
import { STATUS_TIMEOUT_MS, collector, jsonLines, readJson, tokenCount, withRequest } from "./http.js";

const JSON_CONTEXT = 8192;

const headers = (ctx) => (ctx.apiKey ? { Authorization: `Bearer ${ctx.apiKey}` } : {});

async function run(ctx, options, work) {
  try {
    return await withRequest(ctx, options, work);
  } catch (error) {
    if (error.code === "MODEL_NOT_FOUND") {
      throw new AiError("MODEL_NOT_FOUND", `The model "${ctx.model.modelId}" is not installed. Run: ollama pull ${ctx.model.modelId}`);
    }
    if (error.code === "PROVIDER_UNAVAILABLE" && error.message.startsWith("Could not reach")) {
      const local = ["localhost", "127.0.0.1", "[::1]"].includes(new URL(ctx.provider.baseUrl).hostname);
      throw new AiError(
        "PROVIDER_UNAVAILABLE",
        local && !isOllamaInstalled()
          ? "Ollama doesn't appear to be installed. Install it from ollama.com, start it, then try again."
          : `Ollama is not running at ${ctx.provider.baseUrl}. Start Ollama, then try again.`
      );
    }
    throw error;
  }
}

const usage = (body) => ({
  inputTokens: tokenCount(body?.prompt_eval_count),
  outputTokens: tokenCount(body?.eval_count),
});

export const ollamaAdapter = {
  matches: (listed, wanted) => listed.replace(/:latest$/, "") === wanted.replace(/:latest$/, ""),

  listModels: (ctx) =>
    run(ctx, { timeoutMs: STATUS_TIMEOUT_MS }, async (send) => {
      const body = await readJson(ctx, await send("/api/tags", { headers: headers(ctx) }));
      if (!Array.isArray(body?.models)) {
        throw new AiError("INVALID_ENDPOINT", `${ctx.provider.name} did not answer like an Ollama server.`);
      }
      return body.models.map((model) => {
        const modelId = String(model?.name || model?.model || "");
        return {
          modelId,
          displayName: modelId,
          capabilities: guessCapabilities(modelId),
          contextWindow: null,
          metadata: {
            family: model?.details?.family || undefined,
            parameterSize: model?.details?.parameter_size || undefined,
            sizeBytes: Number(model?.size) || undefined,
          },
        };
      });
    }),

  async describeModel(ctx, model) {
    try {
      return await run(ctx, { timeoutMs: STATUS_TIMEOUT_MS }, async (send) => {
        const body = await readJson(
          ctx,
          await send("/api/show", { method: "POST", headers: headers(ctx), body: { model: model.modelId } })
        );
        const caps = Array.isArray(body?.capabilities) ? body.capabilities : null;
        const context = Object.entries(body?.model_info ?? {}).find(([key]) => key.endsWith(".context_length"))?.[1];
        let capabilities = model.capabilities;
        if (caps) {
          capabilities = caps.includes("completion") ? ["text"] : [];
          if (caps.includes("vision")) capabilities.push("vision");
          if (caps.includes("thinking")) capabilities.push("reasoning");
          if (capabilities.includes("text") && model.capabilities.includes("coding")) capabilities.push("coding");
        }
        return { ...model, capabilities, contextWindow: Number(context) || null };
      });
    } catch {
      return model;
    }
  },

  generate: (ctx, task) =>
    run(ctx, task, async (send) => {
      const stream = Boolean(task.onChunk);
      const body = {
        model: ctx.model.modelId,
        messages: task.messages.map(({ role, content, images }) => ({
          role,
          content,
          ...(images?.length ? { images: images.map((image) => image.data) } : {}),
        })),
        stream,
        ...(ctx.provider.config.keepAlive ? { keep_alive: ctx.provider.config.keepAlive } : {}),
        ...(task.schema ? { format: task.schema } : {}),
        options: {
          ...(task.temperature !== undefined ? { temperature: task.temperature } : {}),
          ...(task.schema ? { num_ctx: JSON_CONTEXT } : {}),
        },
      };
      const post = (payload) => send("/api/chat", { method: "POST", headers: headers(ctx), body: payload });
      let response;
      try {
        response = await post(body);
      } catch (error) {
        // Ollama releases before structured outputs only accept format: "json".
        if (!task.schema || !/format|schema/i.test(error.providerDetail ?? "")) {
          throw error;
        }
        response = await post({ ...body, format: "json" });
      }
      if (!stream) {
        const result = await readJson(ctx, response);
        return { content: result?.message?.content, ...usage(result) };
      }
      const out = collector(task.onChunk);
      let last = null;
      for await (const chunk of jsonLines(ctx, response)) {
        if (chunk.error) {
          throw new AiError("PROVIDER_UNAVAILABLE", `${ctx.provider.name} stopped while generating a reply.`);
        }
        out.push(chunk.message?.content);
        last = chunk;
      }
      return { content: out.text, ...usage(last) };
    }),
};
