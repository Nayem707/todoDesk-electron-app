import type {
  QuizActiveResponse,
  QuizAiConfig,
  QuizAiStatus,
  QuizHistoryItem,
  QuizStats,
  QuizSummary,
} from "../types/quiz";

export interface QuizLibraryLoaders {
  getActive: () => Promise<QuizActiveResponse>;
  list: () => Promise<QuizSummary[]>;
  history: () => Promise<QuizHistoryItem[]>;
  stats: () => Promise<QuizStats>;
}

export interface QuizLibrarySnapshot {
  active: QuizActiveResponse | null;
  quizzes: QuizSummary[] | null;
  history: QuizHistoryItem[] | null;
  stats: QuizStats | null;
  errors: unknown[];
}

function settledValue<T>(result: PromiseSettledResult<T> | undefined): T | null {
  return result?.status === "fulfilled" ? result.value : null;
}

function settledError(result: PromiseSettledResult<unknown> | undefined) {
  return result?.status === "rejected" ? result.reason : null;
}

/**
 * `getActive` can auto-submit an expired attempt, so history and stats wait for it.
 * Saved quizzes do not depend on that side effect and load in parallel.
 */
export async function loadQuizLibrary(loaders: QuizLibraryLoaders): Promise<QuizLibrarySnapshot> {
  const listPromise = loaders.list();
  const [activeSettled] = await Promise.allSettled([loaders.getActive()]);
  const [historySettled, statsSettled, listSettled] = await Promise.allSettled([
    loaders.history(),
    loaders.stats(),
    listPromise,
  ]);

  return {
    active: settledValue(activeSettled),
    history: settledValue(historySettled),
    stats: settledValue(statsSettled),
    quizzes: settledValue(listSettled),
    errors: [activeSettled, historySettled, statsSettled, listSettled]
      .map(settledError)
      .filter((error) => error !== null),
  };
}

export interface QuizAiLoaders {
  getConfig: () => Promise<QuizAiConfig>;
  checkConnection: () => Promise<QuizAiStatus>;
}

export interface QuizAiSnapshot {
  config: QuizAiConfig | null;
  status: QuizAiStatus | null;
  errors: unknown[];
}

/** Saved AI config and an Ollama ping do not depend on each other's renderer results. */
export async function loadQuizAi(loaders: QuizAiLoaders): Promise<QuizAiSnapshot> {
  const [configSettled, statusSettled] = await Promise.allSettled([
    loaders.getConfig(),
    loaders.checkConnection(),
  ]);
  return {
    config: settledValue(configSettled),
    status: settledValue(statusSettled),
    errors: [configSettled, statusSettled].map(settledError).filter((error) => error !== null),
  };
}
