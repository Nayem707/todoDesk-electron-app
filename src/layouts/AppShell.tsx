import type { ReactNode, RefObject } from "react";
import type { AppView } from "../types/todo";
import { Sidebar } from "./Sidebar";
import { TitleBar } from "./TitleBar";

interface AppShellProps {
  view: AppView;
  onViewChange: (view: AppView) => void;
  mainRef?: RefObject<HTMLElement | null>;
  children: ReactNode;
}

export function AppShell({ view, onViewChange, mainRef, children }: AppShellProps) {
  return (
    <div className="flex h-full flex-col bg-[rgb(var(--bg))] text-[rgb(var(--text))]">
      <TitleBar />
      <div className="flex min-h-0 flex-1">
        <Sidebar view={view} onViewChange={onViewChange} />
        <main ref={mainRef} className="todo-scroll min-w-0 flex-1">
          {children}
        </main>
      </div>
    </div>
  );
}
