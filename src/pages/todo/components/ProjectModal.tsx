import { useEffect, useId, useRef, useState } from "react";
import { Plus, X } from "lucide-react";
import { Modal } from "../../../components/ui/Modal";
import type { Project, ProjectInput, ResourceLink } from "../types/todo";
import { normalizeResourceUrl, RESOURCE_LINKS_MAX } from "../utils/resourceLinks";
import { DatePicker } from "./DatePicker";

const inputClass =
  "w-full rounded-lg border border-[rgb(var(--border))] bg-transparent px-3 py-2 text-sm outline-none focus:border-[rgb(var(--accent))]";

type LinkRow = ResourceLink & { key: number };

interface ProjectModalProps {
  open: boolean;
  project: Project | null;
  onClose: () => void;
  onSubmit: (input: ProjectInput) => Promise<void> | void;
}

const emptyForm: ProjectInput = {
  name: "",
  description: "",
  startDate: null,
  deadline: null,
};

export function ProjectModal({ open, project, onClose, onSubmit }: ProjectModalProps) {
  const nameId = useId();
  const descriptionId = useId();
  const startDateId = useId();
  const deadlineId = useId();
  const [form, setForm] = useState<ProjectInput>(emptyForm);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [links, setLinks] = useState<LinkRow[]>([]);
  const linkKey = useRef(0);
  const linkRow = (link: ResourceLink = { label: "", url: "" }): LinkRow => ({
    ...link,
    key: linkKey.current++,
  });

  useEffect(() => {
    if (!open) {
      return;
    }
    setError(null);
    const saved = project?.resourceLinks ?? [];
    setLinks(saved.length > 0 ? saved.map((link) => linkRow(link)) : [linkRow()]);
    if (project) {
      setForm({
        name: project.name,
        description: project.description,
        startDate: project.startDate,
        deadline: project.deadline,
      });
    } else {
      setForm(emptyForm);
    }
  }, [open, project]);

  const submit = async () => {
    const name = form.name.trim();
    if (!name) {
      setError("Project name is required.");
      return;
    }
    const resourceLinks: ResourceLink[] = [];
    for (const row of links) {
      const label = row.label.trim();
      if (!label && !row.url.trim()) {
        continue;
      }
      const url = normalizeResourceUrl(row.url);
      if (!url) {
        setError(`Enter a valid link for ${label || `"${row.url.trim()}"`}.`);
        return;
      }
      resourceLinks.push({ label, url });
    }
    setError(null);
    setSubmitting(true);
    try {
      await onSubmit({
        name,
        description: (form.description ?? "").trim(),
        startDate: form.startDate ?? null,
        deadline: form.deadline ?? null,
        resourceLinks,
      });
    } finally {
      setSubmitting(false);
    }
  };

  const updateLink = (key: number, patch: Partial<ResourceLink>) => {
    setError(null);
    setLinks((current) => current.map((row) => (row.key === key ? { ...row, ...patch } : row)));
  };

  return (
    <Modal open={open} labelledBy={nameId} className="todo-scroll max-h-[90vh] max-w-lg">
      <h2 id={nameId} className="text-lg font-semibold">
        {project ? "Edit project" : "Create project"}
      </h2>
      <div className="mt-4 space-y-3">
        <div>
          <label htmlFor={`${nameId}-input`} className="text-sm font-medium">
            Name
          </label>
          <input
            id={`${nameId}-input`}
            value={form.name}
            onChange={(event) =>
              setForm((current) => ({ ...current, name: event.target.value }))
            }
            className="mt-1 w-full rounded-lg border border-[rgb(var(--border))] bg-transparent px-3 py-2 text-sm outline-none focus:border-[rgb(var(--accent))]"
            placeholder="Project name"
            autoFocus
            maxLength={120}
          />
        </div>
        <div>
          <label htmlFor={descriptionId} className="text-sm font-medium">
            Description
          </label>
          <textarea
            id={descriptionId}
            value={form.description ?? ""}
            onChange={(event) =>
              setForm((current) => ({
                ...current,
                description: event.target.value,
              }))
            }
            rows={3}
            maxLength={1000}
            className="mt-1 w-full resize-none rounded-lg border border-[rgb(var(--border))] bg-transparent px-3 py-2 text-sm outline-none focus:border-[rgb(var(--accent))]"
            placeholder="Optional description"
          />
        </div>
        <div>
          <label htmlFor={startDateId} className="text-sm font-medium">
            Start / assign date
          </label>
          <DatePicker
            id={startDateId}
            value={form.startDate ?? null}
            onChange={(startDate) =>
              setForm((current) => ({ ...current, startDate }))
            }
            placeholder="Pick a start date"
            className="mt-1"
          />
          <p className="mt-1 text-xs text-[rgb(var(--muted))]">
            When this project was assigned or started.
          </p>
        </div>
        <div>
          <label htmlFor={deadlineId} className="text-sm font-medium">
            Deadline
          </label>
          <DatePicker
            id={deadlineId}
            value={form.deadline ?? null}
            onChange={(deadline) =>
              setForm((current) => ({ ...current, deadline }))
            }
            placeholder="Pick a deadline"
            className="mt-1"
          />
          <p className="mt-1 text-xs text-[rgb(var(--muted))]">
            Optional. Shown as a live countdown on the project list.
          </p>
        </div>
        <fieldset>
          <legend className="text-sm font-medium">Resource links</legend>
          <div className="mt-1 space-y-2">
            {links.map((row, index) => (
              <div key={row.key} className="flex items-center gap-2">
                <input
                  aria-label={`Resource ${index + 1} name`}
                  value={row.label}
                  onChange={(event) => updateLink(row.key, { label: event.target.value })}
                  className={`${inputClass} !w-32 shrink-0`}
                  placeholder="Name"
                  maxLength={120}
                />
                <input
                  aria-label={`Resource ${index + 1} link`}
                  value={row.url}
                  onChange={(event) => updateLink(row.key, { url: event.target.value })}
                  className={`${inputClass} min-w-0`}
                  placeholder="Google Docs, Figma, or other link"
                  inputMode="url"
                  maxLength={2000}
                />
                <button
                  type="button"
                  aria-label={`Remove resource ${index + 1}`}
                  onClick={() => setLinks((current) => current.filter((item) => item.key !== row.key))}
                  className="shrink-0 rounded-lg p-1.5 text-[rgb(var(--muted))] hover:bg-black/5 hover:text-[rgb(var(--text))] dark:hover:bg-white/10"
                >
                  <X size={16} />
                </button>
              </div>
            ))}
            {links.length < RESOURCE_LINKS_MAX ? (
              <button
                type="button"
                onClick={() => {
                  const row = linkRow();
                  setLinks((current) => [...current, row]);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-dashed border-[rgb(var(--border))] px-3 py-1.5 text-xs font-medium text-[rgb(var(--muted))] hover:border-[rgb(var(--accent))] hover:text-[rgb(var(--text))]"
              >
                <Plus size={14} />
                {links.length === 0 ? "Add link" : "Add more"}
              </button>
            ) : null}
          </div>
        </fieldset>
      </div>
      <div className="sticky -bottom-5 -mx-5 -mb-5 mt-4 bg-[rgb(var(--surface))] px-5 pb-5 pt-3">
        {error && <p role="alert" className="mb-3 text-sm text-[rgb(var(--danger))]">{error}</p>}
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg px-3 py-2 text-sm text-[rgb(var(--muted))] hover:bg-black/5 dark:hover:bg-white/10"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={submitting}
            onClick={() => void submit()}
            className="rounded-lg bg-[rgb(var(--accent))] px-3 py-2 text-sm font-medium text-[rgb(var(--accent-foreground))] disabled:opacity-60"
          >
            {project ? "Save" : "Create"}
          </button>
        </div>
      </div>
    </Modal>
  );
}
