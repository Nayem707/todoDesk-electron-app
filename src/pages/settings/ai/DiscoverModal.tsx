import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { cn } from "../../../utils/cn";
import { getErrorMessage } from "../../../utils/errors";
import { aiConfigService } from "./aiConfigService";
import { ModelPicker } from "./ModelPicker";
import type { AiProvider, DiscoveredModel } from "./types";
import { FormModal, MUTED } from "./ui";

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
        <ModelPicker models={models} picked={picked} onChange={setPicked} />
      )}
    </FormModal>
  );
}
