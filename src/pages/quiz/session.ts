export type QuizView = "dashboard" | "create" | "history" | "settings" | "session" | "result";
export type QuizTabView = Extract<QuizView, "dashboard" | "create" | "history" | "settings">;

/** Remembered across navigation so returning to Quiz reopens the same screen. */
export const quizNav: { view: QuizView; attemptId: string | null } = {
  view: "dashboard",
  attemptId: null,
};

const TAB_VIEWS: QuizTabView[] = ["dashboard", "create", "history", "settings"];

export function restoreQuizSession(input?: { view?: string } | null) {
  if (input?.view && (TAB_VIEWS as string[]).includes(input.view)) {
    quizNav.view = input.view as QuizTabView;
    quizNav.attemptId = null;
  } else if (input?.view === "session" || input?.view === "result") {
    // Mid-quiz / result ids may be stale after days; land on a safe tab.
    quizNav.view = input.view === "result" ? "history" : "dashboard";
    quizNav.attemptId = null;
  }
}
