import { useState } from "react";
import { Cloud, HardDrive, Loader2, Pencil, PlugZap, Plus, Search, Trash2 } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { toast } from "sonner";
import { ConfirmDialog } from "../../../components/ui/ConfirmDialog";
import { EmptyState } from "../../../components/ui/EmptyState";
import { cn } from "../../../utils/cn";
import { aiConfigService } from "./aiConfigService";
import { DiscoverModal } from "./DiscoverModal";
import { ModelModal } from "./ModelModal";
import { ProviderModal } from "./ProviderModal";
import type { AiConfigSnapshot, AiModel, AiProvider } from "./types";
import { CAPABILITY_LABELS, CARD, ICON_BUTTON, MUTED, PRIMARY, SECONDARY, StatusDot, Toggle } from "./ui";
import type { AiConfigState } from "./useAiConfig";

type Dialog =
  | { kind: "provider"; provider: AiProvider | null }
  | { kind: "model"; provider: AiProvider; model: AiModel | null }
  | { kind: "discover"; provider: AiProvider }
  | { kind: "delete"; title: string; description: string; action: () => Promise<unknown> };

export function ModelRegistry({ config, state }: { config: AiConfigSnapshot; state: AiConfigState }) {
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [testing, setTesting] = useState<string[]>([]);
  const reduceMotion = useReducedMotion();
  const { run, reload } = state;
  const close = () => setDialog(null);

  const test = async (id: string, action: () => Promise<void>) => {
    setTesting((prev) => [...prev, id]);
    await action();
    setTesting((prev) => prev.filter((item) => item !== id));
  };

  const testProvider = (provider: AiProvider) =>
    test(provider.id, async () => {
      const result = await run(() => aiConfigService.testProvider(provider.id));
      if (result?.connected) {
        toast.success(`${provider.name} connected · ${result.modelCount} models found`);
      } else if (result) {
        toast.error(result.message);
      }
    });

  const testModel = (model: AiModel) =>
    test(model.id, async () => {
      const result = await run(() => aiConfigService.testModel(model.id));
      if (result?.ok) {
        toast.success(`${model.displayName} replied in ${(result.durationMs / 1000).toFixed(1)}s`);
      } else if (result) {
        toast.error(result.message);
      }
    });

  const addButton = (
    <button type="button" className={PRIMARY} onClick={() => setDialog({ kind: "provider", provider: null })}>
      <Plus size={15} /> Add provider
    </button>
  );

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <p className={cn("text-sm", MUTED)}>Register the AI providers and models TodoDesk can use.</p>
        {config.providers.length ? addButton : null}
      </div>

      {config.providers.length === 0 ? (
        <EmptyState title="No AI providers yet" description="Add a local or cloud provider to start using AI features." action={addButton} />
      ) : null}

      {config.providers.map((provider) => {
        const spec = config.providerTypes.find((item) => item.type === provider.type);
        const Icon = spec?.category === "cloud" ? Cloud : HardDrive;
        const models = config.models.filter((model) => model.providerId === provider.id);
        return (
          <motion.section
            key={provider.id}
            initial={reduceMotion ? false : { opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            className={cn(CARD, !provider.enabled && "opacity-70")}
            aria-label={provider.name}
          >
            <div className="flex flex-wrap items-start gap-3">
              <span className="rounded-lg bg-[rgb(var(--accent))]/10 p-2 text-[rgb(var(--accent))]">
                <Icon size={18} />
              </span>
              <div className="min-w-0 flex-1">
                <h3 className="truncate text-sm font-semibold">{provider.name}</h3>
                <p className={cn("truncate text-xs", MUTED)}>
                  {spec?.label} · {provider.baseUrl}
                  {provider.hasApiKey ? " · Key saved" : ""}
                </p>
                <div className="mt-1">
                  <StatusDot
                    state={provider.status === "connected" ? "ok" : provider.status === "error" ? "bad" : "idle"}
                    label={provider.status === "connected" ? "Connected" : provider.status === "error" ? "Connection failed" : "Not tested"}
                  />
                </div>
              </div>
              <div className="flex items-center gap-1">
                <button type="button" className={SECONDARY} disabled={testing.includes(provider.id)} onClick={() => void testProvider(provider)}>
                  {testing.includes(provider.id) ? <Loader2 size={14} className="animate-spin" /> : <PlugZap size={14} />}
                  Test connection
                </button>
                <button type="button" className={ICON_BUTTON} aria-label={`Edit ${provider.name}`} onClick={() => setDialog({ kind: "provider", provider })}>
                  <Pencil size={15} />
                </button>
                <button
                  type="button"
                  className={ICON_BUTTON}
                  aria-label={`Delete ${provider.name}`}
                  onClick={() =>
                    setDialog({
                      kind: "delete",
                      title: `Delete ${provider.name}?`,
                      description: "Its models, saved key, and purpose assignments will be removed.",
                      action: () => aiConfigService.deleteProvider(provider.id),
                    })
                  }
                >
                  <Trash2 size={15} />
                </button>
                <Toggle
                  checked={provider.enabled}
                  label={`Enable ${provider.name}`}
                  onChange={(enabled) => void run(() => aiConfigService.saveProvider({ id: provider.id, enabled }))}
                />
              </div>
            </div>
            {provider.status === "error" && provider.statusMessage ? (
              <p className="mt-3 rounded-lg bg-[rgb(var(--danger))]/10 px-3 py-2 text-xs text-[rgb(var(--danger))]">{provider.statusMessage}</p>
            ) : null}

            <div className="mt-4 border-t border-[rgb(var(--border))] pt-3">
              <div className="mb-2 flex items-center justify-between gap-2">
                <p className="text-xs font-semibold uppercase tracking-wide text-[rgb(var(--muted))]">Models ({models.length})</p>
                <div className="flex gap-2">
                  <button type="button" className={SECONDARY} onClick={() => setDialog({ kind: "discover", provider })}>
                    <Search size={14} /> Discover
                  </button>
                  <button type="button" className={SECONDARY} onClick={() => setDialog({ kind: "model", provider, model: null })}>
                    <Plus size={14} /> Add model
                  </button>
                </div>
              </div>
              {models.length === 0 ? <p className={cn("py-2 text-sm", MUTED)}>No models registered for this provider.</p> : null}
              <ul className="divide-y divide-[rgb(var(--border))]">
                {models.map((model) => (
                  <li key={model.id} className={cn("flex items-center gap-3 py-2.5", !model.enabled && "opacity-60")}>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{model.displayName}</p>
                      <p className={cn("truncate text-xs", MUTED)}>
                        {[
                          model.modelId,
                          model.contextWindow ? `${model.contextWindow.toLocaleString()} context` : "",
                          model.metadata.parameterSize ?? "",
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                    </div>
                    <div className="hidden flex-wrap gap-1 lg:flex">
                      {model.capabilities.map((cap) => (
                        <span key={cap} className="rounded-full bg-black/5 px-2 py-0.5 text-[11px] dark:bg-white/10">
                          {CAPABILITY_LABELS[cap]}
                        </span>
                      ))}
                    </div>
                    <StatusDot
                      state={model.availability === "available" ? "ok" : model.availability === "unavailable" ? "bad" : "idle"}
                      label={model.availability === "available" ? "Available" : model.availability === "unavailable" ? "Unavailable" : "Unchecked"}
                    />
                    <button type="button" className={ICON_BUTTON} aria-label={`Test ${model.displayName}`} title="Send a test request" disabled={testing.includes(model.id)} onClick={() => void testModel(model)}>
                      {testing.includes(model.id) ? <Loader2 size={15} className="animate-spin" /> : <PlugZap size={15} />}
                    </button>
                    <button type="button" className={ICON_BUTTON} aria-label={`Edit model ${model.displayName}`} onClick={() => setDialog({ kind: "model", provider, model })}>
                      <Pencil size={15} />
                    </button>
                    <button
                      type="button"
                      className={ICON_BUTTON}
                      aria-label={`Delete model ${model.displayName}`}
                      onClick={() =>
                        setDialog({
                          kind: "delete",
                          title: `Delete ${model.displayName}?`,
                          description: "Purposes using this model will lose that assignment.",
                          action: () => aiConfigService.deleteModel(model.id),
                        })
                      }
                    >
                      <Trash2 size={15} />
                    </button>
                    <Toggle
                      checked={model.enabled}
                      label={`Enable model ${model.displayName}`}
                      onChange={(enabled) => void run(() => aiConfigService.saveModel({ id: model.id, enabled }))}
                    />
                  </li>
                ))}
              </ul>
            </div>
          </motion.section>
        );
      })}

      {dialog?.kind === "provider" ? (
        <ProviderModal
          types={config.providerTypes}
          provider={dialog.provider}
          onClose={close}
          onSaved={(saved, modelsError) => {
            close();
            toast.success("Provider saved");
            if (modelsError) {
              toast.error(modelsError);
            }
            void reload().then(() => testProvider(saved));
          }}
        />
      ) : null}
      {dialog?.kind === "model" ? (
        <ModelModal
          provider={dialog.provider}
          model={dialog.model}
          capabilities={config.capabilities}
          onClose={close}
          onSaved={() => {
            close();
            toast.success("Model saved");
            void reload();
          }}
        />
      ) : null}
      {dialog?.kind === "discover" ? (
        <DiscoverModal
          provider={dialog.provider}
          onClose={() => {
            close();
            void reload();
          }}
          onSaved={(count) => {
            close();
            toast.success(`Added ${count} ${count === 1 ? "model" : "models"}`);
            void reload();
          }}
        />
      ) : null}
      <ConfirmDialog
        open={dialog?.kind === "delete"}
        title={dialog?.kind === "delete" ? dialog.title : ""}
        description={dialog?.kind === "delete" ? dialog.description : ""}
        confirmLabel="Delete"
        danger
        onCancel={close}
        onConfirm={async () => {
          if (dialog?.kind === "delete") {
            close();
            await run(dialog.action, "Deleted");
          }
        }}
      />
    </div>
  );
}
