import { useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import { Check, ChevronDown, type LucideIcon } from "lucide-react";
import { cn } from "../../utils/cn";

export interface FilterDropdownItem<Id extends string> {
  id: Id;
  label: string;
  icon: LucideIcon;
  count?: number;
  group?: string;
}

const itemText = ({ label, count }: FilterDropdownItem<string>) =>
  count === undefined ? label : `${label} (${count})`;

interface FilterDropdownProps<Id extends string> {
  items: FilterDropdownItem<Id>[];
  value: Id;
  onChange: (id: Id) => void;
  ariaLabel: string;
  className?: string;
  disabled?: boolean;
  triggerLabel?: string;
}

export function FilterDropdown<Id extends string>({
  items,
  value,
  onChange,
  ariaLabel,
  className,
  disabled = false,
  triggerLabel,
}: FilterDropdownProps<Id>) {
  const [open, setOpen] = useState(false);
  const [alignLeft, setAlignLeft] = useState(false);
  const [openUp, setOpenUp] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const selected = items.find((item) => item.id === value) ?? items[0]!;
  const SelectedIcon = selected.icon;

  useLayoutEffect(() => {
    if (!open) {
      return;
    }
    const root = menuRef.current;
    const panel = root?.querySelector<HTMLElement>('[role="menu"]');
    const trigger = triggerRef.current?.getBoundingClientRect();
    setAlignLeft((panel?.getBoundingClientRect().left ?? 0) < window.innerWidth / 2);
    setOpenUp(Boolean(trigger && trigger.bottom + (panel?.offsetHeight ?? 0) + 8 > window.innerHeight));
    (
      panel?.querySelector<HTMLElement>('[aria-checked="true"]') ??
      panel?.querySelector<HTMLElement>('[role="menuitemradio"]')
    )?.focus();
    const closeOnOutsideClick = (event: PointerEvent) => {
      if (!root?.contains(event.target as Node)) {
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
        disabled={disabled}
        onClick={() => setOpen((current) => !current)}
        className={cn(
          "flex w-48 cursor-pointer items-center gap-2 rounded-lg border border-[rgb(var(--border))] bg-[rgb(var(--surface))] px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--accent))] disabled:cursor-not-allowed disabled:opacity-50",
          className
        )}
        aria-label={`${ariaLabel}, currently ${triggerLabel || itemText(selected)}`}
        title={triggerLabel || undefined}
        aria-haspopup="menu"
        aria-expanded={open}
      >
        <SelectedIcon size={15} className="shrink-0 text-[rgb(var(--muted))]" />
        <span className="flex-1 truncate text-left">{triggerLabel || itemText(selected)}</span>
        <ChevronDown size={14} className="shrink-0 text-[rgb(var(--muted))]" />
      </button>
      {open ? (
        <div
          role="menu"
          aria-label={ariaLabel}
          className={cn(
            "absolute z-20 max-h-96 w-56 overflow-y-auto rounded-xl border border-[rgb(var(--border))] bg-[rgb(var(--surface))] p-1 shadow-xl",
            openUp ? "bottom-full mb-1" : "top-full mt-1",
            alignLeft ? "left-0" : "right-0"
          )}
        >
          {[...new Set(items.map((item) => item.group))].map((group, index) => (
            <div
              key={group ?? ""}
              role={group ? "group" : "none"}
              aria-label={group}
              className={cn(index > 0 && "mt-1 border-t border-[rgb(var(--border))] pt-1")}
            >
              {group ? (
                <div
                  aria-hidden="true"
                  // Keeps focus inside the menu so onBlur does not close it.
                  onMouseDown={(event) => event.preventDefault()}
                  className="truncate px-3 pb-1 pt-1.5 text-xs font-semibold text-[rgb(var(--muted))]"
                >
                  {group}
                </div>
              ) : null}
              {items
                .filter((item) => item.group === group)
                .map((item) => {
                  const { id, icon: Icon } = item;
                  return (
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
                      <span className="min-w-0 flex-1 truncate">{itemText(item)}</span>
                      {id === value ? <Check size={14} className="shrink-0" /> : null}
                    </button>
                  );
                })}
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}
