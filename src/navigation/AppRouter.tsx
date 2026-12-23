import { Suspense } from "react";
import type { AppView } from "../types/app";
import { PageFallback } from "./PageFallback";
import { RouteErrorBoundary } from "./RouteErrorBoundary";
import { renderAppRoute, type RouteRenderContext } from "./routes";

interface AppRouterProps extends RouteRenderContext {
  view: AppView;
}

/** Renders the active view inside the persistent app shell. */
export function AppRouter({ view, ...context }: AppRouterProps) {
  return (
    <RouteErrorBoundary key={view}>
      <Suspense fallback={<PageFallback />}>{renderAppRoute(view, context)}</Suspense>
    </RouteErrorBoundary>
  );
}
