import { AiError } from "../aiErrors.js";
import { guessCapabilities, providerType } from "../aiCatalog.js";
import { assertPublicHost } from "../../webAnalyze/urlSafety.js";
import {
  STATUS_TIMEOUT_MS,
  collector,
  imageResult,
  jsonLines,
  readJson,
  sendTolerant,
  tokenCount,
  withImageRequest,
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
    // OpenRouter's auto routers and batch variants list image output but can't serve this mode.
    if (outputs.includes("image") && !/^openrouter\/|:batch$/.test(modelId)) {
      capabilities = ["image"];
    }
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

/** Fetches a hosted result without the provider key. */
async function downloadImage(ctx, link, timeoutMs) {
  const failed = new AiError("INVALID_REQUEST", `Could not download the image from ${ctx.provider.name}.`);
  try {
    const url = new URL(link, ctx.provider.baseUrl);
    const sameHost = url.origin === new URL(ctx.provider.baseUrl).origin;
    if (!sameHost || providerType(ctx.provider.type).category === "cloud") {
      if (url.protocol !== "https:") throw failed;
      await assertPublicHost(url.hostname);
    }
    const response = await fetch(url, { redirect: "error", signal: AbortSignal.timeout(timeoutMs) });
    if (!response.ok) throw failed;
    return Buffer.from(await response.arrayBuffer());
  } catch {
    throw failed;
  }
}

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
      const openrouter = ctx.provider.type === "openrouter";
      const models = body.data.map((model) => describe(model, openrouter));
      if (!openrouter) {
        return models;
      }
      // Image-only models are left out of OpenRouter's default list.
      const extra = await send("/images/models", { headers: headers(ctx) })
        .then((response) => readJson(ctx, response))
        .catch(() => null);
      const listed = new Set(models.map((model) => model.modelId));
      for (const model of Array.isArray(extra?.data) ? extra.data : []) {
        const params = model?.supported_parameters ?? {};
        const formats = params.output_format?.values;
        const needsSource = params.input_references?.min > 0 || !model?.architecture?.input_modalities?.includes("text");
        if (!listed.has(model?.id) && !needsSource && (!formats || formats.some((f) => ["png", "jpeg", "webp"].includes(f)))) {
          models.push({ ...describe(model, false), capabilities: ["image"] });
        }
      }
      return models;
    }),

  generateImage: (ctx, task) =>
    withImageRequest(ctx, task, async (send) => {
      const { type } = ctx.provider;
      const custom = type !== "openrouter" && !/gpt-image|chatgpt-image/.test(ctx.model.modelId);
      const post = (body) => send("/images/generations", { method: "POST", headers: headers(ctx), body });
      const body = {
        model: ctx.model.modelId,
        prompt: task.messages.at(-1).content,
        ...(custom ? { response_format: "b64_json" } : {}),
      };
      const response = await sendTolerant(post, body, [["response_format", /response_format/i]]);
      const result = await readJson(ctx, response);
      const item = result?.data?.[0];
      const data = item?.b64_json || (item?.url ? await downloadImage(ctx, item.url, task.timeoutMs) : null);
      const cost = Number(result?.usage?.cost);
      return imageResult(ctx, data, {
        inputTokens: tokenCount(result?.usage?.prompt_tokens ?? result?.usage?.input_tokens),
        outputTokens: tokenCount(result?.usage?.completion_tokens ?? result?.usage?.output_tokens),
        ...(type === "openrouter" && Number.isFinite(cost) ? { costUsd: cost } : {}),
      });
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
