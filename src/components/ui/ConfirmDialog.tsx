import { Modal } from "./Modal";

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  danger?: boolean;
  onConfirm: () => void | Promise<void>;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = "Confirm",
  danger = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  return (
    <Modal open={open} role="alertdialog" labelledBy="confirm-title">
      <h2 id="confirm-title" className="text-lg font-semibold">
        {title}
      </h2>
      <p className="mt-2 text-sm text-[rgb(var(--muted))]">{description}</p>
      <div className="mt-5 flex justify-end gap-2">
        <button
          type="button"
          onClick={onCancel}
          className="rounded-lg px-3 py-2 text-sm text-[rgb(var(--muted))] hover:bg-black/5 dark:hover:bg-white/10"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={() => void onConfirm()}
          className={`rounded-lg px-4 py-2 text-sm font-medium text-white ${
            danger ? "bg-[rgb(var(--danger))]" : "bg-[rgb(var(--accent))]"
          }`}
        >
          {confirmLabel}
        </button>
      </div>
    </Modal>
  );
}
