import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { Check, ChevronDown, type LucideIcon } from "lucide-react";
import { cn } from "../../utils/cn";

export interface FilterDropdownItem<Id extends string> {
  id: Id;
  label: string;
  icon: LucideIcon;
  count: number;
}

interface FilterDropdownProps<Id extends string> {
  items: FilterDropdownItem<Id>[];
  value: Id;
  onChange: (id: Id) => void;
  ariaLabel: string;
}

export function FilterDropdown<Id extends string>({
  items,
  value,
  onChange,
  ariaLabel,
}: FilterDropdownProps<Id>) {
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const selected = items.find((item) => item.id === value)!;
  const SelectedIcon = selected.icon;

  useEffect(() => {
    if (!open) {
      return;
    }
    menuRef.current?.querySelector<HTMLElement>('[aria-checked="true"]')?.focus();
    const closeOnOutsideClick = (event: PointerEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("pointerdown", closeOnOutsideClick);
    return () => document.removeEventListener("pointerdown", closeOnOutsideClick);
  }, [open]);

  const close = () => {
    setOpen(false);
    triggerRef.current?.focus();
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape" && open) {
      event.stopPropagation();
      close();
      return;
    }
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") {
      return;
    }
    event.preventDefault();
    if (!open) {
      setOpen(true);
      return;
    }
    const options = Array.from(
      menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitemradio"]') ?? []
    );
    const index = options.indexOf(document.activeElement as HTMLElement);
    const step = event.key === "ArrowDown" ? 1 : -1;
    options[(index + step + options.length) % options.length]?.focus();
  };

  return (
    <div
      ref={menuRef}
      className="relative"
      onKeyDown={onKeyDown}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) {
          setOpen(false);
        }
      }}
    >
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((current) => !current)}
        className="flex w-48 cursor-pointer items-center gap-2 rounded-lg border border-[rgb(var(--border))] bg-[rgb(var(--surface))] px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--accent))]"
        aria-label={`${ariaLabel}, currently ${selected.label} (${selected.count})`}
        aria-haspopup="menu"
        aria-expanded={open}
      >
        <SelectedIcon size={15} className="shrink-0 text-[rgb(var(--muted))]" />
        <span className="flex-1 truncate text-left">
          {selected.label} ({selected.count})
        </span>
        <ChevronDown size={14} className="shrink-0 text-[rgb(var(--muted))]" />
      </button>
      {open ? (
        <div
          role="menu"
          aria-label={ariaLabel}
          className="absolute right-0 top-full z-20 mt-1 w-56 rounded-xl border border-[rgb(var(--border))] bg-[rgb(var(--surface))] p-1 shadow-xl"
        >
          {items.map(({ id, label, icon: Icon, count }) => (
            <button
              key={id}
              type="button"
              role="menuitemradio"
              aria-checked={id === value}
              tabIndex={-1}
              onClick={() => {
                onChange(id);
                close();
              }}
              className={cn(
                "flex w-full cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-left text-sm outline-none hover:bg-black/5 focus:bg-black/5 dark:hover:bg-white/10 dark:focus:bg-white/10",
                id === value && "font-medium text-[rgb(var(--accent))]"
              )}
            >
              <Icon size={15} className="shrink-0" />
              <span className="flex-1">
                {label} ({count})
              </span>
              {id === value ? <Check size={14} /> : null}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
