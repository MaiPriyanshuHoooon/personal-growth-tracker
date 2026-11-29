import { useEffect, type RefObject } from "react";
import { useReducedMotion } from "motion/react";

export const useSpecular = (ref: RefObject<HTMLElement | null>) => {
  const reduced = useReducedMotion();

  useEffect(() => {
    const el = ref.current;
    if (!el || reduced) return;
    let frame = 0;
    let pending: PointerEvent | null = null;

    const flush = () => {
      frame = 0;
      if (!pending) return;
      const rect = el.getBoundingClientRect();
      el.style.setProperty("--lg-x", `${pending.clientX - rect.left}px`);
      el.style.setProperty("--lg-y", `${pending.clientY - rect.top}px`);
      pending = null;
    };
    const onMove = (event: PointerEvent) => {
      pending = event;
      if (!frame) frame = requestAnimationFrame(flush);
    };
    const onLeave = () => {
      pending = null;
      el.style.removeProperty("--lg-x");
      el.style.removeProperty("--lg-y");
    };

    el.addEventListener("pointermove", onMove);
    el.addEventListener("pointerleave", onLeave);
    return () => {
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerleave", onLeave);
      if (frame) cancelAnimationFrame(frame);
    };
  }, [ref, reduced]);
};
