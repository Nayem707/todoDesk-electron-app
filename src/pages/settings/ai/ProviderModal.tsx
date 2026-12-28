import { useEffect, useState } from "react";
import { Loader2, RefreshCw } from "lucide-react";
import { cn } from "../../../utils/cn";
import { getErrorMessage } from "../../../utils/errors";
import { aiConfigService } from "./aiConfigService";
import { detectProvider, hostName } from "./detectProvider";
import { ModelPicker } from "./ModelPicker";
import type { AiProvider, DiscoveredModel, ProviderConfig, ProviderType, ProviderTypeInfo } from "./types";
import { Field, FormModal, ICON_BUTTON, INPUT, MUTED } from "./ui";

const PREVIEW_DELAY_MS = 600;
const MAX_PICKED = 100;

function origin(url: string) {
  try {
    return new URL(url).origin;
  } catch {
    return "";
  }
}

export function ProviderModal({
  types,
  provider,
  onClose,
  onSaved,
}: {
  types: ProviderTypeInfo[];
  provider: AiProvider | null;
  onClose: () => void;
  onSaved: (provider: AiProvider, modelsError?: string) => void;
}) {
  const [choice, setChoice] = useState<ProviderType | "auto">(provider?.type ?? "auto");
  const [customName, setCustomName] = useState<string | null>(provider?.name ?? null);
  const [baseUrl, setBaseUrl] = useState(provider?.baseUrl ?? "");
  const [apiKey, setApiKey] = useState("");
  const [clearApiKey, setClearApiKey] = useState(false);
  const [config, setConfig] = useState<ProviderConfig>(provider?.config ?? {});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [models, setModels] = useState<DiscoveredModel[]>([]);
  const [picked, setPicked] = useState<string[]>([]);
  const [loadingModels, setLoadingModels] = useState(false);
  const [modelsError, setModelsError] = useState("");
  const [attempt, setAttempt] = useState(0);

  const auto = choice === "auto";
  const type = auto ? detectProvider(baseUrl, apiKey) : choice;
  const spec = types.find((item) => item.type === type);
  const url = baseUrl.trim() || spec?.defaultUrl || "";
  const defaultName = auto && type?.startsWith("custom_") ? hostName(url) : (spec?.label ?? "");
  const name = customName ?? defaultName;

  const changeType = (next: ProviderType | "auto") => {
    const info = types.find((item) => item.type === next);
    setChoice(next);
    setBaseUrl(info ? (auto && baseUrl.trim() ? baseUrl : info.defaultUrl) : "");
    if (!provider || customName === spec?.label) {
      setCustomName(null);
    }
    setConfig({});
  };

  const save = async () => {
    if (!type) {
      return;
    }
    setBusy(true);
    setError("");
    try {
      const saved = await aiConfigService.saveProvider({
        id: provider?.id,
        name,
        type,
        baseUrl: url,
        config,
        apiKey: apiKey.trim() || undefined,
        clearApiKey,
      });
      let addError: string | undefined;
      if (picked.length) {
        try {
          await aiConfigService.addDiscovered(saved.id, picked);
        } catch (modelError) {
          addError = getErrorMessage(modelError, "Could not add the selected models.");
        }
      }
      onSaved(saved, addError);
    } catch (saveError) {
      setError(getErrorMessage(saveError, "Could not save this provider."));
      setBusy(false);
    }
  };

  const hasKey =
    Boolean(provider?.hasApiKey) && !clearApiKey && provider?.type === type && origin(provider.baseUrl) === origin(url);
  const canPreview = Boolean(spec && origin(url)) && (spec?.key === "optional" || hasKey || Boolean(apiKey.trim()));
  const { organization, project } = config;

  useEffect(() => {
    setModels([]);
    setPicked([]);
    setModelsError("");
    setLoadingModels(canPreview);
    if (!canPreview || !type) {
      return;
    }
    let active = true;
    const timer = setTimeout(() => {
      aiConfigService
        .previewModels({
          id: provider?.id,
          type,
          baseUrl: url,
          config: { organization: organization ?? "", project: project ?? "" },
          apiKey: apiKey.trim() || undefined,
          clearApiKey,
        })
        .then(
          (result) => active && setModels(result),
          (loadError) => active && setModelsError(getErrorMessage(loadError, "Could not load models."))
        )
        .finally(() => active && setLoadingModels(false));
    }, PREVIEW_DELAY_MS);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [provider?.id, type, url, organization, project, apiKey, clearApiKey, canPreview, attempt]);

  const detectHint = spec
    ? `Detected ${spec.label}.`
    : apiKey.trim() && !baseUrl.trim()
      ? "This key wasn't recognized. Enter the base URL or choose a provider type."
      : "Paste an API key or enter a base URL to detect the provider.";

  const keyField = (
    <>
      <Field
        label={spec?.key === "optional" ? "API key (optional)" : "API key"}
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
      {hasKey && spec?.key === "optional" ? (
        <button type="button" className="text-xs text-[rgb(var(--danger))] hover:underline" onClick={() => setClearApiKey(true)}>
          Remove saved key
        </button>
      ) : null}
    </>
  );

  return (
    <FormModal
      title={provider ? "Edit provider" : "Add provider"}
      submitLabel={picked.length ? `Save with ${picked.length} ${picked.length === 1 ? "model" : "models"}` : "Save provider"}
      busy={busy}
      disabled={!spec}
      error={error}
      onSubmit={() => void save()}
      onClose={onClose}
    >
      <div>
        <Field label="Provider type">
          <select className={INPUT} value={choice} onChange={(event) => changeType(event.target.value as ProviderType | "auto")}>
            {provider ? null : <option value="auto">{spec && auto ? `Auto-detect (${spec.label})` : "Auto-detect"}</option>}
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
        {auto ? (
          <p role="status" className={cn("mt-1 text-xs", spec ? "text-[rgb(var(--accent))]" : MUTED)}>
            {detectHint}
          </p>
        ) : null}
      </div>
      {auto ? keyField : null}
      <Field
        label="API base URL"
        hint={auto && !baseUrl.trim() && spec?.defaultUrl ? `Using ${spec.defaultUrl}` : undefined}
      >
        <input
          className={INPUT}
          value={baseUrl}
          onChange={(event) => setBaseUrl(event.target.value)}
          placeholder={spec?.defaultUrl || "https://example.com/v1"}
          spellCheck={false}
        />
      </Field>
      {auto ? null : keyField}
      <Field label="Name">
        <input className={INPUT} value={name} onChange={(event) => setCustomName(event.target.value)} maxLength={60} />
      </Field>
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <p className="text-sm font-medium">
            {provider ? "Add more models" : "Models"}
            {models.length ? <span className={cn("font-normal", MUTED)}> · {models.length} found</span> : null}
          </p>
          {canPreview ? (
            <button type="button" className={ICON_BUTTON} aria-label="Reload models" title="Reload models" disabled={loadingModels} onClick={() => setAttempt((n) => n + 1)}>
              <RefreshCw size={14} />
            </button>
          ) : null}
        </div>
        {!canPreview ? (
          <p className={cn("text-xs", MUTED)}>
            {!spec ? "Models load once the provider is detected." : `Enter the base URL${spec.key === "required" ? " and API key" : ""} to load models.`}
          </p>
        ) : loadingModels ? (
          <p className={cn("flex items-center gap-2 text-xs", MUTED)}>
            <Loader2 size={13} className="animate-spin" /> Loading models…
          </p>
        ) : modelsError ? (
          <p className="text-xs text-[rgb(var(--danger))]">{modelsError}</p>
        ) : models.length === 0 ? (
          <p className={cn("text-xs", MUTED)}>No new models found. You can add one by its ID later.</p>
        ) : (
          <>
            <p className={cn("text-xs", MUTED)}>Select the models you want to use.</p>
            <ModelPicker models={models} picked={picked} onChange={(next) => setPicked(next.slice(0, MAX_PICKED))} className="max-h-48" />
          </>
        )}
      </div>
      {spec?.options.map((option) => (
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
