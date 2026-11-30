import { useEffect, useRef, type KeyboardEvent, type ReactNode } from "react";
import { X } from "lucide-react";
import { motion } from "motion/react";
import { Button } from "./Button";
import { settle } from "../lib/motion";
import { useMotionAllowed } from "../lib/useMotionAllowed";

const focusable = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export const Sheet = ({ label, onClose, className = "", children }: { label: string; onClose: () => void; className?: string; children: ReactNode }) => {
  const ref = useRef<HTMLDivElement>(null);
  const motionAllowed = useMotionAllowed();

  useEffect(() => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    ref.current?.focus();
    return () => opener?.focus();
  }, []);

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === "Escape") {
      event.stopPropagation();
      onClose();
      return;
    }
    if (event.key !== "Tab" || !ref.current) return;
    const items = [...ref.current.querySelectorAll<HTMLElement>(focusable)].filter((item) => !item.closest("[hidden]"));
    const first = items[0];
    const last = items[items.length - 1];
    if (!first || !last) return;
    if (event.shiftKey && (document.activeElement === first || document.activeElement === ref.current)) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };

  return (
    <div className="sheet-layer">
      <div aria-hidden="true" className="scrim" onClick={onClose} />
      <motion.div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        tabIndex={-1}
        onKeyDown={onKeyDown}
        initial={motionAllowed() ? { opacity: 0, y: 24 } : false}
        animate={{ opacity: 1, y: 0 }}
        transition={settle}
        className={`sheet ${className}`}
      >
        <div className="sheet-head">
          <h2 className="t-title3">{label}</h2>
          <Button className="btn-quiet" onClick={onClose}>
            <X aria-hidden="true" className="btn-icon" />
            Close
          </Button>
        </div>
        <div className="sheet-body">{children}</div>
      </motion.div>
    </div>
  );
};
