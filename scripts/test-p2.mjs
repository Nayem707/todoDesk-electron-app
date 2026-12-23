/**
 * P2 checks: structured IPC errors and concurrent Quiz loaders.
 */
import { ipcFailure, toIpcError, unauthorizedFailure } from "../electron/ipc/ipcError.js";
import { QuizError } from "../electron/quiz/quizErrors.js";
import { AppError, getErrorCategory, getErrorCode, readIpcFailure, unwrap } from "../src/utils/errors.ts";
import { loadQuizAi, loadQuizLibrary } from "../src/pages/quiz/services/quizLoad.ts";

let failures = 0;
function check(name, condition, detail = "") {
  if (condition) {
    console.log(`  ok   ${name}`);
  } else {
    failures += 1;
    console.log(`  FAIL ${name}${detail ? ` — ${detail}` : ""}`);
  }
}

function delay(ms, value) {
  return new Promise((resolve) => setTimeout(() => resolve(value), ms));
}

console.log("\nStructured IPC errors");

const quizMissing = toIpcError(new QuizError("NOT_FOUND", "This quiz no longer exists."));
check("quiz not-found keeps code", quizMissing.code === "NOT_FOUND");
check("quiz not-found category", quizMissing.category === "not_found");
check("quiz not-found keeps user message", quizMissing.message === "This quiz no longer exists.");

const dbError = toIpcError(new QuizError("DATABASE_ERROR", "Could not access the local quiz database. Try again."));
check("database category", dbError.category === "database" && dbError.code === "DATABASE_ERROR");

const ollama = new Error("Ollama is not running. Start it, then try again.");
ollama.name = "OllamaError";
ollama.code = "OLLAMA_UNAVAILABLE";
const network = toIpcError(ollama);
check("network category from Ollama code", network.category === "network" && network.code === "OLLAMA_UNAVAILABLE");

const invalid = toIpcError(new Error("Project name is required."));
check("plain validation message", invalid.category === "validation" && invalid.message === "Project name is required.");

const leaked = new Error("SQLITE_ERROR: no such table todos\n    at Database.prepare (C:\\secret\\db.js:12:3)");
const sanitized = toIpcError(leaked);
check("stack and sqlite details are stripped", !sanitized.message.includes("SQLITE_") && !sanitized.message.includes("C:\\"));
check("sanitized failure stays internal", sanitized.category === "database" || sanitized.category === "internal");

const secret = toIpcError(new Error("Login failed for password=hunter2"));
check("credentials are not returned", !secret.message.includes("hunter2"));

const failure = ipcFailure(new QuizError("INVALID_CONFIG", "Temperature must be between 0 and 1."));
check("ipc payload keeps string error for compatibility", failure.ok === false && failure.error === "Temperature must be between 0 and 1.");
check("ipc payload adds code and category", failure.code === "INVALID_CONFIG" && failure.category === "validation");
check("ipc payload has no stack", !("stack" in failure) && !JSON.stringify(failure).includes("at "));

const rejected = unauthorizedFailure();
check("unauthorized payload", rejected.code === "UNAUTHORIZED" && rejected.category === "unauthorized");

const parsedNew = readIpcFailure(failure);
check("renderer reads structured code", parsedNew.code === "INVALID_CONFIG" && parsedNew.category === "validation");
const parsedOld = readIpcFailure({ ok: false, error: "Project not found." });
check("renderer still reads legacy string errors", parsedOld.message === "Project not found.");

try {
  await unwrap(Promise.resolve(failure));
  check("unwrap throws AppError", false);
} catch (error) {
  check("unwrap preserves code", error instanceof AppError && error.code === "INVALID_CONFIG");
  check("unwrap preserves category", getErrorCategory(error) === "validation");
  check("unwrap preserves message", error instanceof Error && error.message === failure.error);
  check("getErrorCode reads AppError", getErrorCode(error) === "INVALID_CONFIG");
}

console.log("\nConcurrent Quiz loaders");

const started = [];
const library = await loadQuizLibrary({
  getActive: async () => {
    started.push("active-start");
    const value = await delay(40, { attempt: null, expiredAttemptId: null });
    started.push("active-end");
    return value;
  },
  list: async () => {
    started.push("list-start");
    const value = await delay(40, [{ id: "q1" }]);
    started.push("list-end");
    return value;
  },
  history: async () => {
    started.push("history-start");
    check("history waits for getActive", started.includes("active-end"));
    return delay(20, [{ id: "a1" }]);
  },
  stats: async () => {
    started.push("stats-start");
    check("stats waits for getActive", started.includes("active-end"));
    return delay(20, { totalAttempts: 1 });
  },
});

check("list starts alongside getActive", started.indexOf("list-start") < started.indexOf("active-end"));
check("library returns fulfilled slices", library.quizzes?.[0]?.id === "q1" && library.history?.[0]?.id === "a1");
check("library has no errors on success", library.errors.length === 0);

const t0 = Date.now();
const ai = await loadQuizAi({
  getConfig: () => delay(50, { provider: "ollama", baseUrl: "http://localhost:11434", model: "", temperature: 0.4 }),
  checkConnection: () => delay(50, { connected: false, models: [], message: "offline", code: "OLLAMA_UNAVAILABLE" }),
});
const aiElapsed = Date.now() - t0;
check("AI config and connection run in parallel", aiElapsed < 90, `${aiElapsed}ms`);
check("AI loader returns both slices", Boolean(ai.config) && ai.status?.code === "OLLAMA_UNAVAILABLE");

const partial = await loadQuizLibrary({
  getActive: async () => ({ attempt: null, expiredAttemptId: null }),
  list: async () => [{ id: "kept" }],
  history: async () => {
    throw new Error("history failed");
  },
  stats: async () => ({ totalAttempts: 2 }),
});
check("partial library failure keeps quizzes", partial.quizzes?.[0]?.id === "kept" && partial.history === null);
check("partial library failure records the error", partial.errors.length === 1);

const aiPartial = await loadQuizAi({
  getConfig: async () => ({ provider: "ollama", baseUrl: "http://localhost:11434", model: "qwen", temperature: 0.4 }),
  checkConnection: async () => {
    throw new Error("Could not reach Ollama.");
  },
});
check("partial AI failure keeps saved config", aiPartial.config?.model === "qwen" && aiPartial.status === null);
check("partial AI failure records the error", aiPartial.errors.length === 1);

if (failures > 0) {
  console.log(`\n${failures} failed`);
  process.exit(1);
}
console.log("\nAll P2 checks passed");
