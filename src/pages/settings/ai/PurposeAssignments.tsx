import { Code2, FileText, GraduationCap, Image, Languages, MessageSquare, type LucideIcon } from "lucide-react";
import { cn } from "../../../utils/cn";
import { aiConfigService } from "./aiConfigService";
import type { AiConfigSnapshot, Assignment, Purpose, PurposeId } from "./types";
import { CAPABILITY_LABELS, CARD, Field, INPUT, MUTED, Toggle, isUsable, modelLabel, supports } from "./ui";
import type { AiConfigState } from "./useAiConfig";

const ICONS: Record<PurposeId, LucideIcon> = {
  assistant: MessageSquare,
  quiz: GraduationCap,
  vision: Image,
  coding: Code2,
  summarization: FileText,
  translation: Languages,
};

export function PurposeCard({
  config,
  purpose,
  state,
  onSaved,
}: {
  config: AiConfigSnapshot;
  purpose: Purpose;
  state: AiConfigState;
  onSaved?: () => void;
}) {
  const { primaryModelId, fallbackModelId, enabled } = purpose.assignment;
  const Icon = ICONS[purpose.id];
  const options = config.models.filter((model) => isUsable(config, model) && supports(purpose, model));
  const primary = config.models.find((model) => model.id === primaryModelId);
  const fallback = config.models.find((model) => model.id === fallbackModelId);
  const needs = [
    ...purpose.requires.map((cap) => CAPABILITY_LABELS[cap]),
    ...(purpose.anyOf.length ? [purpose.anyOf.map((cap) => CAPABILITY_LABELS[cap]).join(" or ")] : []),
  ].join(" + ");

  const save = async (patch: Partial<Assignment>) => {
    const saved = await state.run(() => aiConfigService.saveAssignment(purpose.id, patch), `${purpose.label} updated`);
    if (saved) {
      onSaved?.();
    }
  };

  const select = (value: string | null, exclude: string | null, empty: string, onChange: (id: string | null) => void, disabled?: boolean) => {
    const current = config.models.find((model) => model.id === value);
    const stale = current && !options.includes(current);
    return (
      <select className={INPUT} value={value ?? ""} disabled={disabled} onChange={(event) => onChange(event.target.value || null)}>
        <option value="" disabled={Boolean(value) && empty === "Choose a model"}>
          {empty}
        </option>
        {stale ? <option value={current.id}>{modelLabel(config, current)} (unavailable)</option> : null}
        {options
          .filter((model) => model.id !== exclude)
          .map((model) => (
            <option key={model.id} value={model.id}>
              {modelLabel(config, model)}
            </option>
          ))}
      </select>
    );
  };

  const warning = [primary, fallback].find((model) => model && !isUsable(config, model));

  return (
    <section className={CARD} aria-label={purpose.label}>
      <div className="flex items-start gap-3">
        <span className="rounded-lg bg-[rgb(var(--accent))]/10 p-2 text-[rgb(var(--accent))]">
          <Icon size={17} />
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="text-sm font-semibold">{purpose.label}</h3>
          <p className={cn("text-xs", MUTED)}>
            {purpose.description} Needs {needs}.
          </p>
        </div>
        <Toggle
          checked={enabled}
          label={`Enable ${purpose.label}`}
          disabled={!enabled && !primaryModelId}
          onChange={(next) => void save({ enabled: next })}
        />
      </div>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <Field label="Primary model">
          {select(primaryModelId, null, "Choose a model", (id) =>
            void save({
              primaryModelId: id,
              fallbackModelId: fallbackModelId === id ? null : fallbackModelId,
              enabled: primaryModelId ? enabled : true,
            })
          )}
        </Field>
        <Field label="Fallback model">
          {select(fallbackModelId, primaryModelId, "None", (id) => void save({ fallbackModelId: id }), !primaryModelId)}
        </Field>
      </div>
      {options.length === 0 ? (
        <p className={cn("mt-2 text-xs", MUTED)}>No enabled model supports {needs}. Add or edit one under AI Models.</p>
      ) : null}
      {warning ? (
        <p className="mt-2 text-xs text-[rgb(var(--danger))]">{warning.displayName} is disabled or unavailable.</p>
      ) : null}
      {enabled && !primaryModelId ? (
        <p className={cn("mt-2 text-xs", MUTED)}>
          {purpose.id === "quiz" ? "An installed Ollama model will be picked on first use." : "Choose a primary model to use this purpose."}
        </p>
      ) : null}
    </section>
  );
}

export function PurposeAssignments({ config, state }: { config: AiConfigSnapshot; state: AiConfigState }) {
  return (
    <div className="space-y-4">
      <p className={cn("text-sm", MUTED)}>
        Choose which model handles each feature.
        {config.preferences.autoFallback ? "" : " Automatic fallback is off in AI Preferences."}
      </p>
      {config.purposes.map((purpose) => (
        <PurposeCard key={purpose.id} config={config} purpose={purpose} state={state} />
      ))}
    </div>
  );
}
