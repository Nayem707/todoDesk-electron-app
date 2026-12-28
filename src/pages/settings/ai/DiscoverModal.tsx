import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { cn } from "../../../utils/cn";
import { getErrorMessage } from "../../../utils/errors";
import { aiConfigService } from "./aiConfigService";
import type { AiProvider, DiscoveredModel } from "./types";
import { CAPABILITY_LABELS, FormModal, INPUT, MUTED } from "./ui";

export function DiscoverModal({
  provider,
  onClose,
  onSaved,
}: {
  provider: AiProvider;
  onClose: () => void;
  onSaved: (count: number) => void;
}) {
  const [models, setModels] = useState<DiscoveredModel[] | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    aiConfigService.discoverModels(provider.id).then(
      (result) => active && setModels(result),
      (loadError) => {
        if (active) {
          setModels([]);
          setError(getErrorMessage(loadError, "Could not load models."));
        }
      }
    );
    return () => {
      active = false;
    };
  }, [provider.id]);

  const query = search.trim().toLowerCase();
  const visible = (models ?? []).filter((m) => `${m.modelId} ${m.displayName}`.toLowerCase().includes(query));

  const save = async () => {
    setBusy(true);
    try {
      const added = await aiConfigService.addDiscovered(provider.id, picked);
      onSaved(added.length);
    } catch (saveError) {
      setError(getErrorMessage(saveError, "Could not add these models."));
      setBusy(false);
    }
  };

  return (
    <FormModal
      title={`Discover models on ${provider.name}`}
      submitLabel={picked.length ? `Add ${picked.length}` : "Add models"}
      busy={busy}
      disabled={picked.length === 0}
      error={error}
      onSubmit={() => void save()}
      onClose={onClose}
    >
      {models === null ? (
        <p className={cn("flex items-center gap-2 text-sm", MUTED)}>
          <Loader2 size={14} className="animate-spin" /> Looking for models…
        </p>
      ) : models.length === 0 ? (
        error ? null : <p className={cn("text-sm", MUTED)}>No new models found. You can still add one by its ID.</p>
      ) : (
        <>
          <input className={INPUT} value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search models" aria-label="Search models" />
          <ul className="todo-scroll max-h-72 space-y-1">
            {visible.slice(0, 200).map((model) => (
              <li key={model.modelId}>
                <label className="flex cursor-pointer items-start gap-2 rounded-lg px-2 py-1.5 hover:bg-black/5 dark:hover:bg-white/10">
                  <input
                    type="checkbox"
                    className="mt-1 accent-[rgb(var(--accent))]"
                    checked={picked.includes(model.modelId)}
                    onChange={(event) =>
                      setPicked((prev) =>
                        event.target.checked ? [...prev, model.modelId] : prev.filter((id) => id !== model.modelId)
                      )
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
          {visible.length > 200 ? <p className={cn("text-xs", MUTED)}>Showing 200 of {visible.length}. Search to narrow the list.</p> : null}
        </>
      )}
    </FormModal>
  );
}
