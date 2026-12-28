import { useState, type ReactNode } from "react";
import { cn } from "../../../utils/cn";
import { aiConfigService } from "./aiConfigService";
import type { AiPreferences } from "./types";
import { CARD, Field, INPUT, MUTED, PRIMARY, Toggle } from "./ui";
import type { AiConfigState } from "./useAiConfig";

function Row({ title, hint, children }: { title: string; hint: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 py-3">
      <div>
        <p className="text-sm font-medium">{title}</p>
        <p className={cn("text-xs", MUTED)}>{hint}</p>
      </div>
      {children}
    </div>
  );
}

export function PreferencesPanel({ preferences, state }: { preferences: AiPreferences; state: AiConfigState }) {
  const [form, setForm] = useState(preferences);
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof AiPreferences>(key: K, value: AiPreferences[K]) => setForm((prev) => ({ ...prev, [key]: value }));
  const dirty = JSON.stringify(form) !== JSON.stringify(preferences);

  const save = async () => {
    setBusy(true);
    const saved = await state.run(() => aiConfigService.savePreferences(form), "AI preferences saved");
    if (saved) {
      setForm(saved);
    }
    setBusy(false);
  };

  return (
    <section className={CARD}>
      <div className="divide-y divide-[rgb(var(--border))]">
        <Row title="Automatic fallback" hint="Use the fallback model when the primary is down, slow, rate limited, or missing.">
          <Toggle checked={form.autoFallback} label="Automatic fallback" onChange={(v) => set("autoFallback", v)} />
        </Row>
        <Row title="Stream responses" hint="Show Assistant replies as they are written.">
          <Toggle checked={form.streaming} label="Stream responses" onChange={(v) => set("streaming", v)} />
        </Row>
        <Row title="Keep conversations" hint="When off, new Assistant chats are removed when TodoDesk closes.">
          <Toggle checked={form.persistConversations} label="Keep conversations" onChange={(v) => set("persistConversations", v)} />
        </Row>
      </div>
      <div className="mt-3 grid gap-4 sm:grid-cols-3">
        <Field label="Timeout (seconds)">
          <input className={INPUT} type="number" min={5} max={900} value={form.timeoutSeconds} onChange={(e) => set("timeoutSeconds", Number(e.target.value))} />
        </Field>
        <Field label="Retry attempts">
          <input className={INPUT} type="number" min={0} max={5} value={form.retryAttempts} onChange={(e) => set("retryAttempts", Number(e.target.value))} />
        </Field>
        <Field label="Error messages">
          <select className={INPUT} value={form.errorHandling} onChange={(e) => set("errorHandling", e.target.value as AiPreferences["errorHandling"])}>
            <option value="detailed">Detailed</option>
            <option value="concise">Concise</option>
          </select>
        </Field>
      </div>
      <p className={cn("mt-4 text-xs", MUTED)}>
        Rejected keys, wrong endpoints, and invalid requests stop immediately so you can fix the configuration.
      </p>
      <div className="mt-4 flex justify-end">
        <button type="button" className={PRIMARY} disabled={!dirty || busy} onClick={() => void save()}>
          Save preferences
        </button>
      </div>
    </section>
  );
}
