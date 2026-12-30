import { AiError } from "../aiErrors.js";

export const STATUS_TIMEOUT_MS = 8_000;

export function endpoint(baseUrl, pathname) {
  const url = new URL(`${baseUrl.replace(/\/+$/, "")}${pathname}`);
  if (url.hostname === "localhost") {
    url.hostname = "127.0.0.1";
  }
  return url;
}

/**
 * Runs `work(fetchJson, fetchStream)` under one timeout that also covers reading the body.
 * Redirects are refused so a key is never forwarded to another host.
 */
export async function withRequest(ctx, { timeoutMs, signal }, work) {
  const timeout = AbortSignal.timeout(timeoutMs);
  const combined = signal ? AbortSignal.any([signal, timeout]) : timeout;
  const send = async (pathname, { method = "GET", headers = {}, body } = {}) => {
    const response = await fetch(endpoint(ctx.provider.baseUrl, pathname), {
      method,
      headers: { ...(body ? { "Content-Type": "application/json" } : {}), ...headers },
      body: body ? JSON.stringify(body) : undefined,
      redirect: "error",
      signal: combined,
    });
    if (!response.ok) {
      throw await httpError(ctx, response);
    }
    return response;
  };
  try {
    return await work(send);
  } catch (error) {
    if (error instanceof AiError) {
      throw error;
    }
    if (signal?.aborted) {
      throw new AiError("CANCELLED", "The request was cancelled.");
    }
    if (timeout.aborted) {
      throw new AiError("TIMEOUT", `${ctx.provider.name} took too long to respond.`);
    }
    if (error?.cause?.message?.includes("redirect")) {
      throw new AiError("INVALID_ENDPOINT", `${ctx.provider.name} redirected the request. Check the base URL.`);
    }
    throw new AiError("PROVIDER_UNAVAILABLE", `Could not reach ${ctx.provider.name}. Check that it is running and online.`);
  }
}

async function httpError(ctx, response) {
  const body = await response.json().catch(() => null);
  const raw = body?.error;
  const detail = String(typeof raw === "string" ? raw : raw?.message || body?.message || "");
  const name = ctx.provider.name;
  const status = response.status;
  const model = ctx.model?.modelId;
  let error;
  if (status === 401 || status === 403 || (status === 400 && /api[ _]?key/i.test(detail))) {
    error = new AiError("AUTH_FAILED", `${name} rejected the saved key. Update it in AI Settings.`);
  } else if (status === 429) {
    error = new AiError("RATE_LIMITED", `${name} is rate limiting requests. Wait a moment and try again.`);
  } else if (status === 402) {
    error = new AiError("PROVIDER_UNAVAILABLE", `${name} reports insufficient credit.`);
  } else if (status === 408 || status === 504) {
    error = new AiError("TIMEOUT", `${name} took too long to respond.`);
  } else if (status === 404 && model && /model/i.test(detail)) {
    error = new AiError("MODEL_NOT_FOUND", `${name} does not have the model "${model}".`);
  } else if (status === 404) {
    error = new AiError("INVALID_ENDPOINT", `${name} has no API at this address. Check the base URL.`);
  } else if (status >= 500) {
    error = new AiError("PROVIDER_UNAVAILABLE", `${name} is having trouble right now (HTTP ${status}).`);
  } else if (/image|vision|multimodal/i.test(detail)) {
    error = new AiError("UNSUPPORTED_CAPABILITY", `${model ?? name} does not accept this kind of input.`);
  } else if (model && /model.*(not found|does not exist|invalid|unknown)|(invalid|unknown) model/i.test(detail)) {
    error = new AiError("MODEL_NOT_FOUND", `${name} does not have the model "${model}".`);
  } else {
    error = new AiError("INVALID_REQUEST", `${name} rejected the request (HTTP ${status}).`);
  }
  // Kept in the main process only, for adapter-level recovery decisions.
  error.providerDetail = ctx.apiKey ? detail.replaceAll(ctx.apiKey, "[redacted]") : detail;
  error.status = status;
  return error;
}

const MAX_IMAGE_BYTES = 12 * 1024 * 1024;

function sniffImage(buffer) {
  const head = buffer.subarray(0, 12).toString("latin1");
  if (head.startsWith("\x89PNG")) return "image/png";
  if (head.startsWith("\xff\xd8\xff")) return "image/jpeg";
  if (head.startsWith("RIFF") && head.endsWith("WEBP")) return "image/webp";
  if (head.startsWith("GIF8")) return "image/gif";
  return null;
}

/** Validates generated image bytes and builds the adapter result. */
export function imageResult(ctx, data, tokens = {}) {
  const buffer = Buffer.isBuffer(data) ? data : Buffer.from(typeof data === "string" ? data : "", "base64");
  if (!buffer.length) {
    throw new AiError("INVALID_REQUEST", `${ctx.model.modelId} did not return an image. Try rewording the prompt.`);
  }
  const mimeType = sniffImage(buffer);
  if (!mimeType) {
    throw new AiError("UNSUPPORTED_CAPABILITY", `${ctx.model.modelId} returned an unsupported image format.`);
  }
  if (buffer.length > MAX_IMAGE_BYTES) {
    throw new AiError("UNSUPPORTED_CAPABILITY", `${ctx.model.modelId} returned an image larger than 12 MB.`);
  }
  return { content: "Generated image", image: { mimeType, buffer }, ...tokens };
}

/** Image models often need billing, so those failures must not mark the whole provider as broken. */
export async function withImageRequest(ctx, task, work) {
  try {
    return await withRequest(ctx, task, work);
  } catch (error) {
    const { status, providerDetail = "" } = error;
    const name = ctx.provider.name;
    if (status === 402 || status === 403 || (status === 429 && /limit: 0|quota|billing|credit/i.test(providerDetail))) {
      throw new AiError("RATE_LIMITED", `${name} refused image generation. Check that your account has billing or credit enabled.`);
    }
    if (status === 400 && error.code !== "AUTH_FAILED" && error.code !== "MODEL_NOT_FOUND") {
      throw new AiError("INVALID_REQUEST", `${name} could not create this image. Try rewording the prompt.`);
    }
    throw error;
  }
}

export async function readJson(ctx, response) {
  try {
    return await response.json();
  } catch (error) {
    if (error?.name === "SyntaxError") {
      throw new AiError("INVALID_RESPONSE", `${ctx.provider.name} returned a response that could not be read.`);
    }
    throw error;
  }
}

/** Yields parsed JSON objects from a newline-delimited or SSE stream. */
export async function* jsonLines(ctx, response) {
  if (!response.body) {
    throw new AiError("INVALID_RESPONSE", `${ctx.provider.name} did not return a stream.`);
  }
  const decoder = new TextDecoder();
  let buffer = "";
  const parse = (line) => {
    const text = line.trim().replace(/^data:\s*/, "");
    if (!text.startsWith("{")) {
      return null;
    }
    try {
      return JSON.parse(text);
    } catch {
      throw new AiError("INVALID_RESPONSE", `${ctx.provider.name} returned a malformed stream.`);
    }
  };
  for await (const chunk of response.body) {
    buffer += decoder.decode(chunk, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";
    for (const line of lines) {
      const value = parse(line);
      if (value) {
        yield value;
      }
    }
  }
  const last = parse(buffer);
  if (last) {
    yield last;
  }
}

export function collector(onChunk) {
  let text = "";
  return {
    push(delta) {
      if (typeof delta === "string" && delta) {
        text += delta;
        onChunk?.(delta, text);
      }
    },
    get text() {
      return text;
    },
  };
}

export const tokenCount = (value) => (Number.isFinite(value) ? value : null);

export function splitSystem(messages) {
  return {
    system: messages.filter((m) => m.role === "system").map((m) => m.content).join("\n\n"),
    turns: messages.filter((m) => m.role !== "system"),
  };
}

/** Providers without a matching schema mode get the schema in the system prompt. */
export function withSchemaHint(messages, schema) {
  if (!schema) {
    return messages;
  }
  const hint = `Respond with only a JSON object matching this JSON Schema:\n${JSON.stringify(schema)}`;
  const index = messages.findIndex((m) => m.role === "system");
  if (index < 0) {
    return [{ role: "system", content: hint }, ...messages];
  }
  return messages.map((m, i) => (i === index ? { ...m, content: `${m.content}\n\n${hint}` } : m));
}

/** Retries once without optional parameters the provider says it does not support. */
export async function sendTolerant(send, body, optional) {
  try {
    return await send(body);
  } catch (error) {
    if (error?.code !== "INVALID_REQUEST") {
      throw error;
    }
    const next = { ...body };
    let changed = false;
    for (const [key, pattern] of optional) {
      if (key in next && pattern.test(error.providerDetail ?? "")) {
        delete next[key];
        changed = true;
      }
    }
    if (!changed) {
      throw error;
    }
    return send(next);
  }
}
