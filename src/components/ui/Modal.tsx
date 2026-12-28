import { useEffect, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useIsPresent, useReducedMotion, type Transition } from "motion/react";
import { cn } from "../../utils/cn";

const SPRING: Transition = { type: "spring", visualDuration: 0.22, bounce: 0.15 };
const FADE: Transition = { duration: 0.16, ease: "easeOut" };
const INSTANT: Transition = { duration: 0 };

interface ModalProps {
  open: boolean;
  labelledBy: string;
  role?: "dialog" | "alertdialog";
  className?: string;
  onBackdropClick?: () => void;
  children: ReactNode;
}

let openModals = 0;

export function Modal({ open, ...props }: ModalProps) {
  useEffect(() => {
    const sidebar = document.getElementById("app-sidebar");
    if (!open || !sidebar) {
      return;
    }
    openModals += 1;
    sidebar.inert = true;
    return () => {
      openModals -= 1;
      sidebar.inert = openModals > 0;
    };
  }, [open]);

  return createPortal(
    <AnimatePresence>{open ? <ModalContent key="modal" {...props} /> : null}</AnimatePresence>,
    document.body
  );
}

function ModalContent({
  labelledBy,
  role = "dialog",
  className,
  onBackdropClick,
  children,
}: Omit<ModalProps, "open">) {
  const isPresent = useIsPresent();
  const reduceMotion = useReducedMotion();
  const hidden = reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.95, y: 12 };
  const shown = reduceMotion ? { opacity: 1 } : { opacity: 1, scale: 1, y: 0 };

  return (
    <div
      inert={!isPresent}
      className={cn(
        "fixed bottom-0 left-60 right-0 top-10 z-50 flex items-center justify-center p-4 text-[rgb(var(--text))]",
        !isPresent && "pointer-events-none"
      )}
    >
      <motion.div
        aria-hidden="true"
        className="absolute inset-0 bg-black/40"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={reduceMotion ? INSTANT : FADE}
        onMouseDown={onBackdropClick}
      />
      <motion.div
        role={role}
        aria-modal="true"
        aria-labelledby={labelledBy}
        initial={hidden}
        animate={shown}
        exit={{ ...hidden, transition: reduceMotion ? INSTANT : FADE }}
        transition={reduceMotion ? INSTANT : SPRING}
        className={cn(
          "relative w-full max-w-md rounded-2xl border border-[rgb(var(--border))] bg-[rgb(var(--surface))] p-5 shadow-xl",
          className
        )}
      >
        {children}
      </motion.div>
    </div>
  );
}
