import { useState } from "react";
import { getErrorMessage } from "../../../utils/errors";
import { aiConfigService } from "./aiConfigService";
import type { AiProvider, ProviderConfig, ProviderType, ProviderTypeInfo } from "./types";
import { Field, FormModal, INPUT } from "./ui";

export function ProviderModal({
  types,
  provider,
  onClose,
  onSaved,
}: {
  types: ProviderTypeInfo[];
  provider: AiProvider | null;
  onClose: () => void;
  onSaved: (provider: AiProvider) => void;
}) {
  const [type, setType] = useState<ProviderType>(provider?.type ?? "ollama");
  const spec = types.find((item) => item.type === type)!;
  const [name, setName] = useState(provider?.name ?? spec.label);
  const [baseUrl, setBaseUrl] = useState(provider?.baseUrl ?? spec.defaultUrl);
  const [apiKey, setApiKey] = useState("");
  const [clearApiKey, setClearApiKey] = useState(false);
  const [config, setConfig] = useState<ProviderConfig>(provider?.config ?? {});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const changeType = (next: ProviderType) => {
    const info = types.find((item) => item.type === next)!;
    if (!name.trim() || name === spec.label) {
      setName(info.label);
    }
    setType(next);
    setBaseUrl(info.defaultUrl);
    setConfig({});
  };

  const save = async () => {
    setBusy(true);
    setError("");
    try {
      const saved = await aiConfigService.saveProvider({
        id: provider?.id,
        name,
        type,
        baseUrl,
        config,
        apiKey: apiKey.trim() || undefined,
        clearApiKey,
      });
      onSaved(saved);
    } catch (saveError) {
      setError(getErrorMessage(saveError, "Could not save this provider."));
      setBusy(false);
    }
  };

  const hasKey = Boolean(provider?.hasApiKey) && !clearApiKey;

  return (
    <FormModal
      title={provider ? "Edit provider" : "Add provider"}
      submitLabel="Save provider"
      busy={busy}
      error={error}
      onSubmit={() => void save()}
      onClose={onClose}
    >
      <Field label="Provider type">
        <select className={INPUT} value={type} onChange={(event) => changeType(event.target.value as ProviderType)}>
          {(["local", "cloud"] as const).map((category) => (
            <optgroup key={category} label={category === "local" ? "Local" : "Cloud"}>
              {types
                .filter((item) => item.category === category)
                .map((item) => (
                  <option key={item.type} value={item.type}>
                    {item.label}
                  </option>
                ))}
            </optgroup>
          ))}
        </select>
      </Field>
      <Field label="Name">
        <input className={INPUT} value={name} onChange={(event) => setName(event.target.value)} maxLength={60} />
      </Field>
      <Field label="API base URL">
        <input
          className={INPUT}
          value={baseUrl}
          onChange={(event) => setBaseUrl(event.target.value)}
          placeholder={spec.defaultUrl || "https://example.com/v1"}
          spellCheck={false}
        />
      </Field>
      <Field
        label={spec.key === "required" ? "API key" : "API key (optional)"}
        hint="Stored encrypted by your operating system and never shown again."
      >
        <input
          className={INPUT}
          type="password"
          autoComplete="off"
          value={apiKey}
          onChange={(event) => setApiKey(event.target.value)}
          placeholder={hasKey ? "Saved. Type to replace it" : "Paste your key"}
        />
      </Field>
      {hasKey && spec.key === "optional" ? (
        <button type="button" className="text-xs text-[rgb(var(--danger))] hover:underline" onClick={() => setClearApiKey(true)}>
          Remove saved key
        </button>
      ) : null}
      {spec.options.map((option) => (
        <Field key={option.key} label={`${option.label} (optional)`}>
          <input
            className={INPUT}
            type={option.kind === "number" ? "number" : "text"}
            min={option.min}
            max={option.max}
            value={config[option.key] ?? ""}
            placeholder={option.placeholder}
            onChange={(event) => setConfig((prev) => ({ ...prev, [option.key]: event.target.value }))}
          />
        </Field>
      ))}
    </FormModal>
  );
}
