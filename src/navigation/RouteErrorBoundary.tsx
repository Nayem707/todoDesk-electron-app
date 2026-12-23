import { Component, type ErrorInfo, type ReactNode } from "react";

interface Props {
  children: ReactNode;
}

interface State {
  failed: boolean;
}

/** Catches lazy-load and render failures so one view cannot blank the shell. */
export class RouteErrorBoundary extends Component<Props, State> {
  state: State = { failed: false };

  static getDerivedStateFromError(): State {
    return { failed: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("[router] view failed", error, info.componentStack);
  }

  render() {
    if (!this.state.failed) {
      return this.props.children;
    }

    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
        <p className="text-sm text-[rgb(var(--muted))]">This view could not be loaded.</p>
        <button
          type="button"
          className="rounded-lg bg-[rgb(var(--accent))] px-3 py-1.5 text-sm font-medium text-[rgb(var(--accent-foreground))]"
          onClick={() => window.location.reload()}
        >
          Reload
        </button>
      </div>
    );
  }
}
