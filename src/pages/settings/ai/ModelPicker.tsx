import { useState } from "react";
import { cn } from "../../../utils/cn";
import type { DiscoveredModel } from "./types";
import { CAPABILITY_LABELS, INPUT, MUTED } from "./ui";

export function ModelPicker({
  models,
  picked,
  onChange,
  className = "max-h-72",
}: {
  models: DiscoveredModel[];
  picked: string[];
  onChange: (picked: string[]) => void;
  className?: string;
}) {
  const [search, setSearch] = useState("");
  const query = search.trim().toLowerCase();
  const visible = models.filter((m) => `${m.modelId} ${m.displayName}`.toLowerCase().includes(query));

  return (
    <>
      <input
        className={INPUT}
        value={search}
        onChange={(event) => setSearch(event.target.value)}
        onKeyDown={(event) => event.key === "Enter" && event.preventDefault()}
        placeholder="Search models"
        aria-label="Search models"
      />
      <ul className={cn("todo-scroll space-y-1", className)}>
        {visible.slice(0, 200).map((model) => (
          <li key={model.modelId}>
            <label className="flex cursor-pointer items-start gap-2 rounded-lg px-2 py-1.5 hover:bg-black/5 dark:hover:bg-white/10">
              <input
                type="checkbox"
                className="mt-1 accent-[rgb(var(--accent))]"
                checked={picked.includes(model.modelId)}
                onChange={(event) =>
                  onChange(event.target.checked ? [...picked, model.modelId] : picked.filter((id) => id !== model.modelId))
                }
              />
              <span className="min-w-0">
                <span className="block truncate text-sm">{model.modelId}</span>
                <span className={cn("block text-xs", MUTED)}>
                  {model.capabilities.map((cap) => CAPABILITY_LABELS[cap]).join(", ")}
                  {model.contextWindow ? ` · ${model.contextWindow.toLocaleString()} tokens` : ""}
                </span>
              </span>
            </label>
          </li>
        ))}
      </ul>
      {visible.length === 0 ? <p className={cn("text-xs", MUTED)}>No models match your search.</p> : null}
      {visible.length > 200 ? <p className={cn("text-xs", MUTED)}>Showing 200 of {visible.length}. Search to narrow the list.</p> : null}
    </>
  );
}
