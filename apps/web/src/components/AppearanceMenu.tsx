import { useEffect, useId, useRef, useState } from "react";
import { Palette } from "lucide-react";
import { motion } from "motion/react";
import { AppearanceCard } from "./AppearanceCard";
import { settle } from "../lib/motion";
import { useMotionAllowed } from "../lib/useMotionAllowed";

export const AppearanceMenu = () => {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const id = useId();
  const motionAllowed = useMotionAllowed();

  const close = (returnFocus: boolean) => {
    setOpen(false);
    if (returnFocus) button.current?.focus();
  };

  useEffect(() => {
    if (!open) return;
    panel.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") close(true);
    };
    const onPointerDown = (event: Event) => {
      const target = event.target as Node;
      if (!panel.current?.contains(target) && !button.current?.contains(target)) close(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointerDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointerDown);
    };
  }, [open]);

  return (
    <div className="appearance">
      <button
        ref={button}
        type="button"
        aria-label="Appearance"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={() => (open ? close(true) : setOpen(true))}
        className="chrome-btn"
      >
        <Palette aria-hidden="true" />
      </button>
      {open && (
        <motion.div
          ref={panel}
          id={id}
          role="dialog"
          aria-label="Appearance"
          tabIndex={-1}
          initial={motionAllowed() ? { opacity: 0, scale: 0.96 } : false}
          animate={{ opacity: 1, scale: 1 }}
          transition={settle}
          style={{ transformOrigin: "top right" }}
          className="popover"
        >
          <AppearanceCard />
        </motion.div>
      )}
    </div>
  );
};
