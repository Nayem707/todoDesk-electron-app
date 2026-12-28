import { useEffect, useState } from "react";
import { Check, Loader2, PlugZap, Save, X } from "lucide-react";
import { CopyButton } from "../../components/ui/CopyButton";
import { PurposeCard, useAvailabilityCheck } from "../settings/ai/PurposeAssignments";
import { ConfigGate } from "../settings/ai/ui";
import { useAiConfig } from "../settings/ai/useAiConfig";
import { CARD, PRIMARY_BUTTON, SECONDARY_BUTTON } from "./constants/styles";
import { useQuizAi } from "./hooks/useQuizAi";
import type { QuizAiConfig, QuizAiStatus } from "./types/quiz";
import { cn } from "../../utils/cn";

const HELP_COMMANDS = [
  { label: "Start Ollama", command: "ollama serve" },
  { label: "Install a recommended model", command: "ollama pull qwen2.5:7b" },
  { label: "Smaller, faster model", command: "ollama pull llama3.2" },
];

export function QuizAiSettings() {
  const ai = useQuizAi();
  const registry = useAiConfig();
  useAvailabilityCheck(registry);
  const [temperature, setTemperature] = useState(0.4);
  const [saving, setSaving] = useState(false);
  const [initialized, setInitialized] = useState(false);

  useEffect(() => {
    if (ai.config && !initialized) {
      setTemperature(ai.config.temperature);
      setInitialized(true);
    }
  }, [ai.config, initialized]);

  const dirty = Boolean(ai.config) && temperature !== ai.config?.temperature;

  const test = async () => {
    await ai.reload();
    await ai.check();
    await registry.reload();
  };

  const save = async () => {
    setSaving(true);
    await ai.save({ temperature });
    setSaving(false);
  };

  if (ai.loading && !ai.config) {
    return <div className="h-80 animate-pulse rounded-2xl bg-black/10 dark:bg-white/10" />;
  }

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="space-y-5">
        <ConfigGate state={registry}>
          {(config) => {
            const purpose = config.purposes.find((item) => item.id === "quiz");
            return purpose ? <PurposeCard config={config} purpose={purpose} state={registry} onSaved={() => void test()} /> : null;
          }}
        </ConfigGate>

        <section className={cn(CARD, "space-y-5")}>
          <p className="text-sm text-[rgb(var(--muted))]">
            {ai.config?.local === false
              ? "Quiz prompts are sent to the cloud provider you assigned."
              : "Quiz questions and performance analysis run on your local AI provider."}{" "}
            Add providers and models in Settings → AI Models.
          </p>

          <label className="block">
            <span className="flex items-center justify-between text-sm font-medium">
              Temperature <span className="tabular-nums text-[rgb(var(--muted))]">{temperature.toFixed(2)}</span>
            </span>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={temperature}
              onChange={(event) => setTemperature(Number(event.target.value))}
              className="mt-2 w-full accent-[rgb(var(--accent))]"
            />
            <span className="mt-0.5 flex justify-between text-xs text-[rgb(var(--muted))]">
              <span>Focused</span>
              <span>Varied</span>
            </span>
          </label>

          <div className="flex flex-wrap gap-2 border-t border-[rgb(var(--border))] pt-4">
            <button type="button" className={SECONDARY_BUTTON} onClick={() => void test()} disabled={ai.checking}>
              {ai.checking ? <Loader2 size={14} className="animate-spin" /> : <PlugZap size={14} />} Test Connection
            </button>
            <button type="button" className={cn(PRIMARY_BUTTON, "ml-auto")} onClick={() => void save()} disabled={saving || !dirty}>
              {saving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />} Save
            </button>
          </div>
        </section>
      </div>

      <aside className="space-y-5">
        <section className={CARD}>
          <h3 className="text-sm font-semibold">Status</h3>
          <StatusLines status={ai.status} config={ai.config} checking={ai.checking} />
        </section>
        {ai.config?.provider === "ollama" && (
          <section className={CARD}>
            <h3 className="text-sm font-semibold">Setup help</h3>
            <p className="mt-1 text-xs text-[rgb(var(--muted))]">
              Install Ollama from ollama.com, then run these commands in a terminal.
            </p>
            <ul className="mt-3 space-y-2">
              {HELP_COMMANDS.map((item) => (
                <li key={item.command}>
                  <p className="text-xs text-[rgb(var(--muted))]">{item.label}</p>
                  <div className="mt-0.5 flex items-center justify-between gap-2 rounded-md bg-black/5 px-2 py-1 font-mono text-xs dark:bg-white/10">
                    <code>{item.command}</code>
                    <CopyButton value={item.command} label={`Copy "${item.command}"`} />
                  </div>
                </li>
              ))}
            </ul>
          </section>
        )}
      </aside>
    </div>
  );
}

function StatusLines({ status, config, checking }: { status: QuizAiStatus | null; config: QuizAiConfig | null; checking: boolean }) {
  if (checking) {
    return (
      <p className="mt-3 flex items-center gap-2 text-sm text-[rgb(var(--muted))]">
        <Loader2 size={14} className="animate-spin" /> Checking the AI model…
      </p>
    );
  }
  if (!status) {
    return <p className="mt-3 text-sm text-[rgb(var(--muted))]">Press Test Connection to check the AI model.</p>;
  }

  const lines: { ok: boolean; text: string; detail?: string }[] = [];
  if (!status.connected) {
    lines.push({ ok: false, text: "AI unavailable", detail: status.message });
  } else {
    const usingFallback = Boolean(config?.model && status.model && status.model !== config.model);
    lines.push({ ok: true, text: usingFallback ? "Fallback connected" : `${config?.providerName || "Provider"} connected` });
    if (status.models.length === 0) {
      lines.push({ ok: false, text: "No models available", detail: status.message });
    } else if (!config?.model) {
      lines.push({ ok: true, text: `${status.models.length} ${status.models.length === 1 ? "model" : "models"} installed`, detail: "A suitable model is chosen automatically." });
    } else if (status.modelAvailable) {
      lines.push({ ok: true, text: "Model Available", detail: status.model });
    } else {
      lines.push({ ok: false, text: "Model not available", detail: status.message });
    }
  }

  return (
    <ul className="mt-3 space-y-2.5">
      {lines.map((line) => (
        <li key={line.text} className="flex items-start gap-2">
          <span
            className={cn(
              "mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-white",
              line.ok ? "bg-emerald-500" : "bg-rose-500"
            )}
            aria-hidden
          >
            {line.ok ? <Check size={11} strokeWidth={3} /> : <X size={11} strokeWidth={3} />}
          </span>
          <div className="min-w-0">
            <p className="text-sm font-medium">
              <span className="sr-only">{line.ok ? "OK: " : "Problem: "}</span>
              {line.text}
            </p>
            {line.detail && <p className="break-words text-xs text-[rgb(var(--muted))]">{line.detail}</p>}
          </div>
        </li>
      ))}
    </ul>
  );
}
