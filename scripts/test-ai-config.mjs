/**
 * AI provider registry, task router, and Assistant/Quiz integration against mock provider servers.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { createRequire, registerHooks } from "node:module";
import { runMigrations } from "../electron/database/migrations.js";
import { ipcFailure } from "../electron/ipc/ipcError.js";
import { detectProvider } from "../src/pages/settings/ai/detectProvider.ts";
import { filterUsage, summarizeUsage, usageBuckets } from "../src/pages/settings/ai/usageStats.ts";

const require = createRequire(import.meta.url);
const SQL = await require("sql.js/dist/sql-asm.js")();
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "tododesk-ai-"));

globalThis.__db = new SQL.Database();
globalThis.__db.run("PRAGMA foreign_keys = ON;");
globalThis.__dataDir = dataDir;
runMigrations(globalThis.__db);

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "electron") {
      return { url: "mock:electron", shortCircuit: true };
    }
    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    if (url === "mock:electron") {
      return {
        format: "module",
        shortCircuit: true,
        source: `
          export const app = { getPath: () => globalThis.__dataDir };
          export const safeStorage = {
            isEncryptionAvailable: () => globalThis.__cipher !== false,
            encryptString: (s) => Buffer.from([...s].reverse().join("")),
            decryptString: (b) => [...b.toString()].reverse().join(""),
          };`,
      };
    }
    if (url.endsWith("/electron/database/connection.js")) {
      return {
        format: "module",
        shortCircuit: true,
        source: "export const getDb = () => globalThis.__db; export const schedulePersist = () => {};",
      };
    }
    return nextLoad(url, context);
  },
});

const config = await import("../electron/ai/aiConfigService.js");
const repo = await import("../electron/database/aiRegistryRepository.js");
const router = await import("../electron/ai/aiRouter.js");
const assistant = await import("../electron/ai/aiService.js");
const quiz = await import("../electron/quiz/quizService.js");

const KEY = "sk-test-SECRET-123";
const calls = [];
const state = { ollamaDown: false, cloudStatus: 200, reply: null };

let counter = 0;
const quizReply = () =>
  JSON.stringify({
    title: "Mock Quiz",
    questions: Array.from({ length: 5 }, () => {
      counter += 1;
      return {
        question: `Question number ${counter} about distinct concept ${counter * 7919}?`,
        options: [`opt${counter}a`, `opt${counter}b`, `opt${counter}c`, `opt${counter}d`],
        correctAnswer: `opt${counter}b`,
        explanation: "Because this is the mocked correct option.",
        concept: "Mock",
        estimatedTime: 20,
      };
    }),
  });

const server = http.createServer(async (req, res) => {
  let raw = "";
  for await (const chunk of req) raw += chunk;
  const body = raw ? JSON.parse(raw) : null;
  const url = new URL(req.url, "http://x");
  const [, kind] = url.pathname.split("/");
  const route = url.pathname.slice(kind.length + 1);
  calls.push({ kind, route, body, headers: req.headers });
  const json = (status, value) => {
    res.writeHead(status, { "Content-Type": "application/json" });
    res.end(JSON.stringify(value));
  };
  const text = state.reply?.() ?? `reply from ${body?.model ?? route}`;

  if (kind === "ollama") {
    if (state.ollamaDown) return json(503, { error: "down" });
    if (route === "/api/tags") {
      return json(200, { models: ["llama3.2:latest", "qwen2.5vl:latest", "mistral:7b", "nomic-embed-text"].map((name) => ({ name })) });
    }
    if (route === "/api/show") {
      return json(200, { capabilities: ["completion"], model_info: { "x.context_length": 4096 } });
    }
    if (body.stream) {
      res.writeHead(200);
      res.write(JSON.stringify({ message: { content: text } }) + "\n");
      return res.end(JSON.stringify({ done: true, prompt_eval_count: 10, eval_count: 5 }) + "\n");
    }
    return json(200, { message: { content: text }, prompt_eval_count: 10, eval_count: 5 });
  }

  const auth = req.headers.authorization?.replace("Bearer ", "") ?? req.headers["x-api-key"] ?? req.headers["x-goog-api-key"];
  if (auth !== KEY) return json(401, { error: { message: `bad key ${auth}` } });
  if (route === "/key") return json(200, { data: {} });
  if (route === "/images/models") {
    if (!state.images) return json(404, {});
    const architecture = { input_modalities: ["text", "image"], output_modalities: ["image"] };
    return json(200, { data: [
      { id: "acme/edit", architecture, supported_parameters: { input_references: { min: 1 } } },
      { id: "acme/painter", architecture },
    ] });
  }
  if (route === "/images/generations") {
    if (state.cloudStatus !== 200) return json(state.cloudStatus, { error: { message: "nope" } });
    return json(200, { data: [{ b64_json: state.images }], usage: { cost: 0.04 } });
  }
  if (route.includes("nano-banana")) {
    if (state.geminiStatus) return json(state.geminiStatus, { error: { message: "Quota exceeded, limit: 0" } });
    return json(200, { candidates: [{ content: { parts: [{ text: "Here" }, { inlineData: { mimeType: "image/png", data: state.images } }] } }] });
  }
  if (route === "/models") {
    if (kind === "gemini") {
      const names = state.images ? ["gemini-2.5-flash", "gemini-nano-banana-3"] : ["gemini-2.5-flash"];
      return json(200, { models: names.map((n) => ({ name: `models/${n}`, supportedGenerationMethods: ["generateContent"] })) });
    }
    if (kind === "anthropic") return json(200, { data: [{ id: "claude-test", display_name: "Claude Test" }] });
    return json(200, {
      data: [
        { id: "gpt-test", architecture: { input_modalities: ["text", "image"] }, pricing: { prompt: "0.000001", completion: "0.000002" } },
        { id: "plain-test" },
      ],
    });
  }
  if (state.cloudStatus !== 200) return json(state.cloudStatus, { error: { message: "nope" } });
  if (kind === "anthropic") {
    return json(200, { content: [{ type: "text", text }], usage: { input_tokens: 3, output_tokens: 2 } });
  }
  if (kind === "gemini") {
    return json(200, { candidates: [{ content: { parts: [{ text }] } }], usageMetadata: { promptTokenCount: 4, candidatesTokenCount: 2 } });
  }
  const usage = { prompt_tokens: 1000, completion_tokens: 1000 };
  if (body.stream) {
    res.writeHead(200, { "Content-Type": "text/event-stream" });
    res.write(`data: ${JSON.stringify({ choices: [{ delta: { content: text } }] })}\n\n`);
    res.write(`data: ${JSON.stringify({ choices: [], usage })}\n\n`);
    return res.end("data: [DONE]\n\n");
  }
  return json(200, { choices: [{ message: { content: text } }], usage });
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const base = `http://127.0.0.1:${server.address().port}`;

const code = async (fn) => {
  try {
    await fn();
    return null;
  } catch (error) {
    return error.code ?? error.message;
  }
};
const task = { messages: [{ role: "user", content: "hi" }] };
const ok = (name) => console.log(`  ok   ${name}`);

try {
  // Migration defaults
  const seeded = config.getSnapshot();
  const ollama = seeded.providers[0];
  const llama = seeded.models.find((m) => m.modelId === "llama3.2");
  const qwen = seeded.models.find((m) => m.modelId === "qwen2.5vl");
  assert.equal(repo.getAssignment("assistant").primaryModelId, llama.id);
  assert.equal(repo.getAssignment("vision").primaryModelId, qwen.id);
  ok("defaults migrate the existing Ollama setup");

  assert.equal(detectProvider("", "sk-ant-abc"), "anthropic");
  assert.equal(detectProvider("", "sk-or-v1-abc"), "openrouter");
  assert.equal(detectProvider("", "AIzaSyabc"), "gemini");
  assert.equal(detectProvider("", "sk-proj-abc"), "openai");
  assert.equal(detectProvider("", "unknown"), null);
  assert.equal(detectProvider("", "sk-generic"), null);
  assert.equal(detectProvider("https://api.groq.com/openai/v1", "gsk_x"), "custom_cloud");
  assert.equal(detectProvider("https://proxy.example.com/v1", "sk-ant-abc"), "anthropic");
  assert.equal(detectProvider("http://localhost:11434", ""), "ollama");
  assert.equal(detectProvider("http://127.0.0.1:1234/v1", ""), "lmstudio");
  assert.equal(detectProvider("http://192.168.1.5:8080/v1", "sk-x"), "custom_local");
  ok("provider type is detected from key or URL");

  // 1. Local Ollama provider. Ollama uses the origin only, so serve it on its own port.
  const ollamaServer = http.createServer((req, res) => {
    req.url = `/ollama${req.url}`;
    server.emit("request", req, res);
  });
  await new Promise((resolve) => ollamaServer.listen(0, "127.0.0.1", resolve));
  const ollamaUrl = `http://127.0.0.1:${ollamaServer.address().port}`;
  config.saveProvider({ id: ollama.id, baseUrl: ollamaUrl });
  const extra = config.saveProvider({ type: "ollama", name: "Second Ollama", baseUrl: "http://127.0.0.1:1" });
  assert.equal(extra.type, "ollama");
  assert.equal(await code(() => config.saveProvider({ type: "ollama", name: "Dup", baseUrl: ollamaUrl })), "INVALID_CONFIG");
  ok("1. add a local Ollama provider");

  // 2. Cloud provider with key
  assert.equal(await code(() => config.saveProvider({ type: "openrouter", name: "NoKey" })), "INVALID_CONFIG");
  assert.equal(await code(() => config.saveProvider({ type: "openai", name: "Plain", baseUrl: "http://example.com", apiKey: KEY })), "INVALID_ENDPOINT");
  const cloud = config.saveProvider({ type: "openrouter", name: "Router", baseUrl: `${base}/cloud`, apiKey: KEY });
  assert.equal(cloud.hasApiKey, true);
  const stored = fs.readFileSync(path.join(dataDir, "ai-keys", `${cloud.id}.bin`), "utf8");
  assert.ok(!stored.includes(KEY));
  globalThis.__cipher = false;
  assert.equal(await code(() => config.saveProvider({ type: "openai", name: "Unsafe", apiKey: KEY })), "STORAGE_UNAVAILABLE");
  assert.ok(!repo.listProviders().some((p) => p.name === "Unsafe"));
  globalThis.__cipher = true;
  ok("2. add a cloud provider with an encrypted key");

  // 3. Multiple models
  const found = await config.discoverModels(cloud.id);
  assert.equal(found.length, 2);
  const [gpt, plain] = await config.addDiscoveredModels(cloud.id, ["gpt-test", "plain-test"]);
  assert.ok(gpt.capabilities.includes("vision"));
  assert.equal(gpt.metadata.inputPrice, 1);
  assert.equal(repo.listModels().filter((m) => m.providerId === cloud.id).length, 2);
  assert.equal(await code(() => config.saveModel({ providerId: ollama.id, modelId: "llama3.2:latest" })), "INVALID_CONFIG");
  const before = repo.listProviders().length;
  const preview = await config.previewModels({ type: "openai", baseUrl: `${base}/openai`, apiKey: KEY });
  assert.equal(preview.length, 2);
  assert.equal(repo.listProviders().length, before);
  assert.deepEqual(await config.previewModels({ id: cloud.id }), []);
  assert.equal(await code(() => config.previewModels({ id: cloud.id, baseUrl: "http://127.0.0.1:2/v1" })), "AUTH_FAILED");
  assert.equal(await code(() => config.previewModels({ type: "openai", baseUrl: `${base}/openai`, apiKey: "bad" })), "AUTH_FAILED");
  const ollamaFound = await config.discoverModels(ollama.id);
  assert.ok(!ollamaFound.some((m) => m.modelId.startsWith("llama3.2")));
  assert.equal(ollamaFound.find((m) => m.modelId === "mistral:7b").contextWindow, 4096);
  ok("3. register multiple models without duplicates");

  // 4. Connectivity
  const probe = await config.testProvider(ollama.id);
  assert.equal(probe.connected, true);
  assert.equal(repo.getModel(llama.id).availability, "available");
  assert.equal((await router.testModel(gpt.id)).ok, true);
  ok("4. test provider and model connectivity");

  // 5, 6. Assignments
  config.saveAssignment("assistant", { primaryModelId: gpt.id, fallbackModelId: llama.id });
  config.saveAssignment("quiz", { primaryModelId: llama.id, fallbackModelId: gpt.id });
  config.saveAssignment("translation", { primaryModelId: gpt.id, enabled: true });
  assert.equal(repo.getAssignment("assistant").primaryModelId, gpt.id);
  assert.equal(repo.getAssignment("quiz").primaryModelId, llama.id);
  assert.equal(repo.getAssignment("translation").primaryModelId, gpt.id);
  ok("5-6. assign different models and reuse one model");

  // 7. Rejections
  assert.equal(await code(() => config.saveAssignment("vision", { primaryModelId: plain.id })), "UNSUPPORTED_CAPABILITY");
  assert.equal(await code(() => config.saveAssignment("coding", { primaryModelId: plain.id, enabled: true })), "UNSUPPORTED_CAPABILITY");
  assert.equal(await code(() => config.saveAssignment("assistant", { fallbackModelId: gpt.id })), "INVALID_CONFIG");
  assert.equal(await code(() => config.saveAssignment("summarization", { enabled: true })), "INVALID_CONFIG");
  config.saveModel({ id: plain.id, enabled: false });
  assert.equal(await code(() => config.saveAssignment("summarization", { primaryModelId: plain.id })), "MODEL_DISABLED");
  config.saveModel({ id: plain.id, enabled: true });
  const ghost = config.saveModel({ providerId: cloud.id, modelId: "ghost" });
  await config.testProvider(cloud.id);
  assert.equal(await code(() => config.saveAssignment("summarization", { primaryModelId: ghost.id })), "MODEL_NOT_FOUND");
  assert.equal(await code(() => config.saveModel({ id: qwen.id, capabilities: ["text"] })), "UNSUPPORTED_CAPABILITY");
  config.deleteModel(ghost.id);
  ok("7. reject incompatible, disabled, and unavailable models");

  // 8. Primary
  config.clearUsage();
  config.savePreferences({ retryAttempts: 0 });
  const primary = await router.runTask("assistant", task);
  assert.equal(primary.model, "gpt-test");
  assert.equal(primary.fallbackUsed, false);
  assert.ok(Math.abs(config.getUsage().costUsd - 0.003) < 1e-9);
  assert.equal(config.getUsage().events.length, 1);
  assert.equal(config.getUsage().events[0].modelName, "gpt-test");
  const sample = [
    { createdAt: "2026-12-29T08:00:00.000Z", providerName: "Cloud", modelName: "gpt-test", success: true, durationMs: 10, inputTokens: 40, outputTokens: 10, costUsd: null },
    { createdAt: "2026-12-20T08:00:00.000Z", providerName: "Cloud", modelName: "other", success: true, durationMs: 10, inputTokens: 5, outputTokens: 1, costUsd: null },
  ];
  const recent = filterUsage(sample, "7d", "all", new Date("2026-12-29T12:00:00"));
  assert.equal(recent.length, 1);
  assert.equal(summarizeUsage(recent).models[0].peakInput, 40);
  assert.equal(usageBuckets(recent, "7d", new Date("2026-12-29T12:00:00")).at(-1).tokens, 50);
  ok("8. run on the primary model");

  // 9. Fallback
  state.cloudStatus = 503;
  const chunks = [];
  const backup = await router.runTask("assistant", { ...task, onChunk: (d, t) => chunks.push(t) });
  assert.equal(backup.model, "llama3.2");
  assert.equal(backup.fallbackUsed, true);
  assert.equal(chunks[0], "");
  assert.equal(config.getUsage().fallbacks[0].reason, "PROVIDER_UNAVAILABLE");
  state.ollamaDown = true;
  assert.equal(await code(() => router.runTask("assistant", task)), "FALLBACK_FAILED");
  state.ollamaDown = false;
  config.savePreferences({ autoFallback: false });
  assert.equal(await code(() => router.runTask("assistant", task)), "PROVIDER_UNAVAILABLE");
  config.savePreferences({ autoFallback: true });
  state.cloudStatus = 400;
  assert.equal(await code(() => router.runTask("assistant", task)), "INVALID_REQUEST");
  state.cloudStatus = 504;
  assert.equal((await router.runTask("assistant", task)).fallbackUsed, true);
  state.cloudStatus = 200;
  config.savePreferences({ retryAttempts: 1, autoFallback: false });
  state.cloudStatus = 503;
  const notices = [];
  assert.equal(
    await code(() => router.runTask("assistant", { ...task, onStatus: (notice) => notices.push(notice) })),
    "PROVIDER_UNAVAILABLE"
  );
  assert.equal(notices.length, 1);
  assert.match(notices[0], /Retrying/);
  config.savePreferences({ retryAttempts: 0, autoFallback: true });
  state.cloudStatus = 200;
  ok("9. fall back only for eligible failures");

  // 10. Invalid credentials
  config.saveProvider({ id: cloud.id, apiKey: "wrong-key" });
  assert.equal((await config.testProvider(cloud.id)).code, "AUTH_FAILED");
  const authError = await router.runTask("assistant", task).catch((e) => e);
  assert.equal(authError.code, "AUTH_FAILED");
  assert.ok(!JSON.stringify(ipcFailure(authError)).includes("wrong-key"));
  config.saveProvider({ id: cloud.id, apiKey: KEY });
  ok("10. invalid credentials are reported");

  // 11. Unavailable provider
  const down = await config.testProvider(extra.id);
  assert.equal(down.connected, false);
  assert.equal(down.code, "PROVIDER_UNAVAILABLE");
  config.deleteProvider(extra.id);
  ok("11. unavailable providers are reported");

  // Other adapters
  for (const [type, modelId] of [["anthropic", "claude-test"], ["gemini", "gemini-2.5-flash"], ["openai", "gpt-test"], ["lmstudio", "gpt-test"]]) {
    const provider = config.saveProvider({ type, name: type, baseUrl: `${base}/${type}`, apiKey: KEY });
    const [model] = await config.addDiscoveredModels(provider.id, [modelId]);
    config.saveAssignment("summarization", { primaryModelId: model.id, enabled: true });
    const result = await router.runTask("summarization", {
      messages: [{ role: "system", content: "sys" }, { role: "user", content: "hi", images: [{ mimeType: "image/png", data: "AAAA" }] }],
      schema: { type: "object" },
    });
    assert.equal(result.model, modelId);
    assert.ok(result.inputTokens > 0);
    config.deleteProvider(provider.id);
    assert.equal(repo.getAssignment("summarization").primaryModelId, null);
    assert.ok(!fs.existsSync(path.join(dataDir, "ai-keys", `${provider.id}.bin`)));
  }
  ok("Anthropic, Gemini, OpenAI, and LM Studio adapters respond");

  // 12. Assistant
  const status = await assistant.getAiStatus("assistant", true);
  assert.equal(status.modelReady, true);
  assert.ok(status.modes.some((m) => m.id === "translation"));
  const events = [];
  const chat = await assistant.sendMessage(null, "Hello", { emit: (e) => events.push(e.phase), purpose: "translation" });
  assert.equal(chat.assistantMessage.content, "reply from gpt-test");
  assert.ok(events.includes("chunk"));
  assert.match(calls.at(-1).body.messages[0].content, /Translate/);
  const session = assistant.getSessionStats(chat.conversation.id, "translation");
  assert.equal(session.totals.requests, 1);
  assert.equal(session.models.length, 1);
  assert.equal(session.models[0].inputTokens, 1000);
  assert.equal(session.models[0].outputTokens, 1000);
  assert.equal(session.requests[0].inputTokens, 1000);
  assert.equal(session.requests[0].outputTokens, 1000);
  assert.ok(session.context.estimatedTokens > 0);
  assert.equal(session.messages.user, 1);
  assert.ok(session.activities.some((item) => item.activityType === "message_sent"));
  assert.ok(session.activities.some((item) => item.activityType === "reply_received"));
  const replyActivity = session.activities.find((item) => item.activityType === "reply_received");
  assert.equal(replyActivity.inputTokens, 1000);
  assert.equal(replyActivity.outputTokens, 1000);
  assert.equal(replyActivity.tokenCount, 2000);
  assistant.recordClientActivity(chat.conversation.id, {
    activityType: "model_changed",
    oldValue: "Gemini 3.5 Flash Lite",
    newValue: "Gemini 3.8 Flash",
  });
  assert.equal(assistant.getSessionStats(chat.conversation.id, "translation").activities[0].activityType, "model_changed");
  repo.recordUsage({ purpose: "assistant", providerName: "Router", modelName: "gpt-test", success: true, durationMs: 12, inputTokens: 8, outputTokens: 3 });
  const claimed = assistant.getSessionStats(chat.conversation.id, "translation");
  assert.equal(claimed.totals.requests, 2);
  assert.equal(claimed.totals.inputTokens, 1008);
  config.savePreferences({ persistConversations: false, streaming: false });
  const temp = await assistant.sendMessage(null, "Temp");
  assert.equal(calls.at(-1).body.stream, false);
  assistant.purgeTemporaryConversations();
  assert.deepEqual(assistant.listConversations().map((c) => c.id), [chat.conversation.id]);
  assert.ok(temp.conversation.id);
  config.savePreferences({ persistConversations: true, streaming: true });
  ok("12. Assistant chat works through the router");

  // 13. Quiz
  state.reply = quizReply;
  const generated = await quiz.generateQuiz({ topic: "JavaScript", questionCount: 5, difficulty: "easy", questionTypes: ["single_choice"], timeMode: "none" });
  assert.equal(generated.error, null, generated.error?.message);
  assert.equal(generated.quiz.model, "llama3.2");
  assert.ok(calls.at(-1).body.format);
  state.ollamaDown = true;
  const viaFallback = await quiz.generateQuiz({ topic: "JavaScript", questionCount: 5, difficulty: "easy", questionTypes: ["single_choice"], timeMode: "none" });
  assert.equal(viaFallback.error, null, viaFallback.error?.message);
  assert.equal(viaFallback.quiz.model, "gpt-test");
  state.ollamaDown = false;
  state.reply = null;
  assert.equal(quiz.saveAiConfig({ temperature: 0.6 }).temperature, 0.6);
  ok("13. Quiz generation works through the router");

  // 14. Vision
  const png = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=";
  const image = await assistant.sendImageMessage(chat.conversation.id, "What is this?", { mimeType: "image/png", data: png });
  assert.equal(image.assistantMessage.content, "reply from qwen2.5vl");
  assert.equal(calls.at(-1).body.messages[0].images[0], png);
  config.saveAssignment("vision", { primaryModelId: gpt.id });
  await assistant.sendImageMessage(chat.conversation.id, "Again", { mimeType: "image/png", data: png });
  assert.match(calls.at(-1).body.messages[0].content[1].image_url.url, /^data:image\/png;base64,/);
  ok("14. image understanding uses the vision model");

  const { rankModels } = await import("../electron/ai/autoModel.js");
  const cand = (modelId, contextWindow, capabilities = ["text"]) => ({
    model: { id: modelId, modelId, displayName: modelId, contextWindow, capabilities, metadata: {} },
    provider: { name: "P", type: "gemini" },
  });
  const pool = [cand("gemini-flash-lite", 8000), cand("gemini-pro", 200000, ["text", "coding", "reasoning"])];
  const pick = (content, usage = []) =>
    rankModels(pool, { purpose: "assistant", messages: [{ role: "user", content }], usage })[0].model.id;
  assert.equal(pick("hi there"), "gemini-flash-lite");
  assert.equal(pick("debug this python function"), "gemini-pro");
  assert.equal(pick("compare these two plans"), "gemini-pro");
  const longChat = Array.from({ length: 4 }, () => ({ role: "user", content: "a".repeat(10000) }));
  assert.equal(rankModels(pool, { purpose: "translation", messages: [...longChat, { role: "user", content: "hi" }] })[0].model.id, "gemini-pro");
  assert.equal(pick("hi there", [{ providerName: "P", modelName: "gemini-flash-lite", success: false, durationMs: 5, createdAt: new Date().toISOString() }]), "gemini-pro");
  config.clearUsage();
  await config.testProvider(cloud.id);
  await config.testProvider(ollama.id);
  const others = repo.listModels().filter((m) => m.enabled && m.id !== gpt.id && m.id !== llama.id);
  for (const m of others) config.saveModel({ id: m.id, enabled: false });
  config.saveModel({ id: gpt.id, capabilities: ["text", "vision", "coding", "reasoning"] });
  state.cloudStatus = 429;
  const autoChat = await assistant.sendMessage(null, "debug this code", { auto: true });
  state.cloudStatus = 200;
  assert.equal(autoChat.model, llama.displayName);
  assert.equal(config.getUsage().fallbacks[0].reason, "RATE_LIMITED");
  for (const m of others) config.saveModel({ id: m.id, enabled: true });
  assistant.deleteConversation(autoChat.conversation.id);
  ok("auto mode ranks models and switches on failure");

  // New modes
  assert.ok((await assistant.getAiStatus()).modes.some((m) => m.id === "writing"));
  const written = await assistant.sendMessage(null, "Write a note", { purpose: "writing" });
  assert.equal(written.model, gpt.displayName);
  assert.match(calls.at(-1).body.messages[0].content, /proofread/);
  config.saveAssignment("writing", { enabled: false });
  assert.ok(!(await assistant.getAiStatus()).modes.some((m) => m.id === "writing"));
  assistant.deleteConversation(written.conversation.id);

  assert.equal((await assistant.getAiStatus("image", true)).modelReady, false);
  state.images = png;
  const gemini = config.saveProvider({ type: "gemini", name: "Gem", baseUrl: `${base}/gemini`, apiKey: KEY });
  config.invalidateCheck(cloud.id);
  const [imageStatus] = await Promise.all([assistant.getAiStatus("image"), assistant.getAiStatus("image")]);
  assert.equal(imageStatus.modelReady, true);
  const imageModels = repo.listModels().filter((m) => m.capabilities.includes("image"));
  assert.deepEqual(imageModels.map((m) => m.modelId).sort(), ["acme/painter", "gemini-nano-banana-3"]);
  const [painter, banana] = ["acme/painter", "gemini-nano-banana-3"].map((id) => imageModels.find((m) => m.modelId === id));
  assert.equal((await router.testModel(painter.id)).ok, true);
  config.clearUsage();
  config.saveAssignment("image", { primaryModelId: painter.id, enabled: true });
  const drawn = await assistant.sendMessage(null, "A red fox", { purpose: "image" });
  assert.equal(calls.at(-1).body.prompt, "A red fox");
  assert.equal(drawn.assistantMessage.imageUrl, `data:image/png;base64,${png}`);
  assert.equal(config.getUsage().costUsd, 0.04);
  state.cloudStatus = 402;
  assert.equal(await code(() => assistant.sendMessage(drawn.conversation.id, "A blue fox", { purpose: "image" })), "AI_GENERATION_FAILED");
  assert.equal(repo.getProvider(cloud.id).status, "connected");
  state.cloudStatus = 200;
  const redrawn = await assistant.retryAssistant(drawn.conversation.id, { purpose: "image" });
  assert.ok(redrawn.messages.at(-1).imageUrl);
  config.saveAssignment("image", { primaryModelId: banana.id });
  const viaGemini = await assistant.sendMessage(drawn.conversation.id, "A fox", { purpose: "image" });
  assert.deepEqual(calls.at(-1).body.generationConfig.responseModalities, ["TEXT", "IMAGE"]);
  assert.ok(viaGemini.assistantMessage.imageUrl);
  state.geminiStatus = 429;
  const switched = await assistant.sendMessage(drawn.conversation.id, "A fox", { purpose: "image", auto: true });
  assert.equal(switched.model, "acme/painter");
  state.geminiStatus = 0;
  state.images = null;
  assistant.deleteConversation(drawn.conversation.id);
  config.deleteModel(painter.id);
  config.deleteProvider(gemini.id);
  ok("new modes pick default models and generated images are saved");

  // 15. No leakage
  const exposed = JSON.stringify([config.getSnapshot(), config.getUsage(), await config.testProvider(cloud.id), quiz.getAiConfig(), await assistant.getAiStatus()]);
  assert.ok(!exposed.includes(KEY));
  assert.ok(!Buffer.from(globalThis.__db.export()).includes(KEY));
  globalThis.__db.run("PRAGMA foreign_keys = ON;");
  const moved = config.saveProvider({ type: "custom_local", name: "Mover", baseUrl: `${base}/m`, apiKey: KEY });
  assert.equal(config.saveProvider({ id: moved.id, baseUrl: "http://127.0.0.1:2/v1" }).hasApiKey, false);
  config.deleteProvider(moved.id);
  ok("15. credentials stay out of IPC results and SQLite");

  // 16. Persistence
  const snapshot = JSON.stringify(config.getSnapshot());
  globalThis.__db = new SQL.Database(globalThis.__db.export());
  globalThis.__db.run("PRAGMA foreign_keys = ON;");
  runMigrations(globalThis.__db);
  assert.equal(JSON.stringify(config.getSnapshot()), snapshot);
  assert.equal((await config.testProvider(cloud.id)).connected, true);
  ok("16. configuration persists across a database reload");

  // Legacy migration
  const db = globalThis.__db;
  db.run(`DROP TABLE ai_purpose_assignments; DROP TABLE ai_models; DROP TABLE ai_providers; DROP TABLE ai_preferences; DROP TABLE ai_usage;
    ALTER TABLE ai_conversations DROP COLUMN temporary; DELETE FROM schema_migrations WHERE version IN (22, 23);
    UPDATE ai_configuration SET base_url = 'http://localhost:11434', model = 'llama3.2:latest';`);
  runMigrations(db);
  const migrated = repo.getModel(repo.getAssignment("quiz").primaryModelId);
  assert.equal(migrated.modelId, "llama3.2");
  assert.equal(repo.listModels().length, 2);
  assert.equal(quiz.getAiConfig().temperature, 0.6);
  assert.equal(assistant.listConversations().length, 1);
  ok("legacy quiz settings and conversations survive migration");

  ollamaServer.close();
  console.log("\nAll AI config tests passed.");
} finally {
  server.close();
  server.closeAllConnections();
  fs.rmSync(dataDir, { recursive: true, force: true });
}
