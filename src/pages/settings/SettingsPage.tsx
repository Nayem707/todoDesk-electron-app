import { useState } from "react";
import {
  Activity,
  AppWindow,
  CheckCircle2,
  Cpu,
  Database,
  HardDrive,
  Info,
  Layers,
  Monitor,
  Moon,
  Settings2,
  Shield,
  SlidersHorizontal,
  Sun,
  Trash2,
  Workflow,
  type LucideIcon,
} from "lucide-react";
import { ConfirmDialog } from "../../components/ui/ConfirmDialog";
import { Tabs } from "../../components/ui/Tabs";
import { ModelRegistry } from "./ai/ModelRegistry";
import { PreferencesPanel } from "./ai/PreferencesPanel";
import { PurposeAssignments } from "./ai/PurposeAssignments";
import { UsagePanel } from "./ai/UsagePanel";
import { ConfigGate } from "./ai/ui";
import { useAiConfig } from "./ai/useAiConfig";
import { useSettings } from "./store/SettingsProvider";
import { useTodos } from "../todo/store/TodoProvider";

type SettingsTab = "general" | "models" | "purposes" | "preferences" | "usage";

export function SettingsPage() {
  const [tab, setTab] = useState<SettingsTab>("general");

  return (
    <div className={`mx-auto space-y-5 p-6 ${tab === "usage" ? "max-w-5xl" : "max-w-4xl"}`}>
      <div>
        <h1 className="text-2xl font-semibold">Settings</h1>
        <p className="mt-1 text-sm text-[rgb(var(--muted))]">
          Appearance, AI models, safety, and local data.
        </p>
      </div>
      <Tabs<SettingsTab>
        items={[
          { id: "general", label: "General", icon: Settings2 },
          { id: "models", label: "AI Models", icon: Cpu },
          { id: "purposes", label: "Purposes", icon: Workflow },
          { id: "preferences", label: "AI Preferences", icon: SlidersHorizontal },
          { id: "usage", label: "Usage & Status", icon: Activity },
        ]}
        value={tab}
        onChange={setTab}
        ariaLabel="Settings sections"
      />
      {tab === "general" ? <GeneralSettings /> : <AiSettings tab={tab} />}
    </div>
  );
}

function AiSettings({ tab }: { tab: Exclude<SettingsTab, "general"> }) {
  const state = useAiConfig();
  return (
    <ConfigGate state={state}>
      {(config) =>
        tab === "models" ? (
          <ModelRegistry config={config} state={state} />
        ) : tab === "purposes" ? (
          <PurposeAssignments config={config} state={state} />
        ) : tab === "preferences" ? (
          <PreferencesPanel preferences={config.preferences} state={state} />
        ) : (
          <UsagePanel config={config} state={state} />
        )
      }
    </ConfigGate>
  );
}

function GeneralSettings() {
  const { settings, updateSettings } = useSettings();
  const { clearAll, clearCompleted, stats } = useTodos();
  const [confirm, setConfirm] = useState<"completed" | "all" | null>(null);

  return (
    <div className="space-y-6">

      <section className="rounded-2xl border border-[rgb(var(--border))] bg-[rgb(var(--surface))] p-5">
        <h2 className="flex items-center gap-1.5 text-sm font-semibold">
          <Sun size={15} aria-hidden="true" />
          Theme
        </h2>
        <p className="mt-1 text-sm text-[rgb(var(--muted))]">
          Light, dark, or match the operating system.
        </p>
        <div className="mt-3 grid grid-cols-3 gap-2">
          {(
            [
              ["light", Sun],
              ["dark", Moon],
              ["system", Monitor],
            ] as const
          ).map(([theme, Icon]) => (
            <button
              key={theme}
              type="button"
              onClick={() => void updateSettings({ theme })}
              className={`inline-flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-sm capitalize ${
                settings.theme === theme
                  ? "border-[rgb(var(--accent))] bg-[rgb(var(--accent))]/10 font-medium"
                  : "border-[rgb(var(--border))] hover:bg-black/5 dark:hover:bg-white/10"
              }`}
            >
              <Icon size={14} aria-hidden="true" />
              {theme}
            </button>
          ))}
        </div>
      </section>

      <section className="rounded-2xl border border-[rgb(var(--border))] bg-[rgb(var(--surface))] p-5">
        <h2 className="flex items-center gap-1.5 text-sm font-semibold">
          <Shield size={15} aria-hidden="true" />
          Safety
        </h2>
        <label className="mt-3 flex items-start gap-3 text-sm">
          <input
            type="checkbox"
            checked={settings.confirmBeforeDelete}
            onChange={(event) =>
              void updateSettings({ confirmBeforeDelete: event.target.checked })
            }
            className="mt-0.5 accent-[rgb(var(--accent))]"
          />
          <span>
            <span className="flex items-center gap-1.5 font-medium">
              <Trash2 size={14} className="text-[rgb(var(--muted))]" aria-hidden="true" />
              Confirm before deleting tasks
            </span>
            <span className="mt-0.5 block text-[rgb(var(--muted))]">
              Recommended. Prevents accidental data loss.
            </span>
          </span>
        </label>
      </section>

      <section className="rounded-2xl border border-[rgb(var(--border))] bg-[rgb(var(--surface))] p-5">
        <h2 className="flex items-center gap-1.5 text-sm font-semibold">
          <Database size={15} aria-hidden="true" />
          Data
        </h2>
        <p className="mt-1 text-sm text-[rgb(var(--muted))]">
          Tasks and clipboard history are stored locally in SQLite on this computer.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setConfirm("completed")}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[rgb(var(--border))] px-3 py-2 text-sm hover:bg-black/5 dark:hover:bg-white/10"
          >
            <CheckCircle2 size={14} aria-hidden="true" />
            Clear completed ({stats?.completed ?? 0})
          </button>
          <button
            type="button"
            onClick={() => setConfirm("all")}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[rgb(var(--danger))] px-3 py-2 text-sm font-medium text-white"
          >
            <Trash2 size={14} aria-hidden="true" />
            Clear all tasks
          </button>
        </div>
      </section>

      <section className="rounded-2xl border border-[rgb(var(--border))] bg-[rgb(var(--surface))] p-5">
        <h2 className="flex items-center gap-1.5 text-sm font-semibold">
          <Info size={15} aria-hidden="true" />
          Application
        </h2>
        <dl className="mt-3 space-y-2 text-sm">
          <Row icon={AppWindow} label="Name" value="TodoDesk" />
          <Row icon={Info} label="Version" value="1.0.0" />
          <Row icon={HardDrive} label="Storage" value="SQLite in the user data folder" />
          <Row icon={Layers} label="Architecture" value="Electron main → preload → React" />
        </dl>
      </section>

      <ConfirmDialog
        open={confirm === "completed"}
        title="Clear completed tasks?"
        description="Completed tasks will be permanently deleted from the local database."
        confirmLabel="Clear completed"
        danger
        onCancel={() => setConfirm(null)}
        onConfirm={async () => {
          await clearCompleted();
          setConfirm(null);
        }}
      />
      <ConfirmDialog
        open={confirm === "all"}
        title="Clear all tasks?"
        description="This removes every task. This cannot be undone."
        confirmLabel="Delete everything"
        danger
        onCancel={() => setConfirm(null)}
        onConfirm={async () => {
          await clearAll();
          setConfirm(null);
        }}
      />
    </div>
  );
}

function Row({ icon: Icon, label, value }: { icon: LucideIcon; label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <dt className="flex items-center gap-1.5 text-[rgb(var(--muted))]">
        <Icon size={14} aria-hidden="true" />
        {label}
      </dt>
      <dd>{value}</dd>
    </div>
  );
}
