import { useState } from "react";
import { getErrorMessage } from "../../../utils/errors";
import { aiConfigService } from "./aiConfigService";
import type { AiModel, AiProvider, Capability } from "./types";
import { CAPABILITY_LABELS, Field, FormModal, INPUT } from "./ui";

const numberOrNull = (value: string) => (value.trim() === "" ? null : Number(value));

export function ModelModal({
  provider,
  model,
  capabilities,
  onClose,
  onSaved,
}: {
  provider: AiProvider;
  model: AiModel | null;
  capabilities: Capability[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const [modelId, setModelId] = useState(model?.modelId ?? "");
  const [displayName, setDisplayName] = useState(model?.displayName ?? "");
  const [caps, setCaps] = useState<Capability[]>(model?.capabilities ?? ["text"]);
  const [context, setContext] = useState(model?.contextWindow?.toString() ?? "");
  const [inputPrice, setInputPrice] = useState(model?.metadata.inputPrice?.toString() ?? "");
  const [outputPrice, setOutputPrice] = useState(model?.metadata.outputPrice?.toString() ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const save = async () => {
    setBusy(true);
    setError("");
    try {
      await aiConfigService.saveModel({
        id: model?.id,
        providerId: provider.id,
        modelId,
        displayName: displayName.trim() || modelId.trim(),
        capabilities: caps,
        contextWindow: numberOrNull(context),
        metadata: { inputPrice: numberOrNull(inputPrice), outputPrice: numberOrNull(outputPrice) },
      });
      onSaved();
    } catch (saveError) {
      setError(getErrorMessage(saveError, "Could not save this model."));
      setBusy(false);
    }
  };

  return (
    <FormModal
      title={model ? `Edit ${model.displayName}` : `Add model to ${provider.name}`}
      submitLabel="Save model"
      busy={busy}
      error={error}
      onSubmit={() => void save()}
      onClose={onClose}
    >
      <Field label="Model ID" hint="The exact identifier your provider uses.">
        <input className={INPUT} value={modelId} onChange={(event) => setModelId(event.target.value)} spellCheck={false} autoFocus />
      </Field>
      <Field label="Display name">
        <input className={INPUT} value={displayName} onChange={(event) => setDisplayName(event.target.value)} placeholder={modelId} />
      </Field>
      <fieldset>
        <legend className="text-sm font-medium">Capabilities</legend>
        <div className="mt-2 flex flex-wrap gap-4">
          {capabilities.map((cap) => (
            <label key={cap} className="flex cursor-pointer items-center gap-2 text-sm">
              <input
                type="checkbox"
                className="accent-[rgb(var(--accent))]"
                checked={caps.includes(cap)}
                onChange={(event) =>
                  setCaps((prev) => (event.target.checked ? [...prev, cap] : prev.filter((item) => item !== cap)))
                }
              />
              {CAPABILITY_LABELS[cap]}
            </label>
          ))}
        </div>
      </fieldset>
      <Field label="Context window (optional)">
        <input className={INPUT} type="number" min={1} value={context} onChange={(event) => setContext(event.target.value)} placeholder="Tokens" />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Input price (optional)" hint="USD per 1M tokens">
          <input className={INPUT} type="number" min={0} step="any" value={inputPrice} onChange={(event) => setInputPrice(event.target.value)} />
        </Field>
        <Field label="Output price (optional)" hint="USD per 1M tokens">
          <input className={INPUT} type="number" min={0} step="any" value={outputPrice} onChange={(event) => setOutputPrice(event.target.value)} />
        </Field>
      </div>
    </FormModal>
  );
}
