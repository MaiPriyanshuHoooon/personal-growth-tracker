import type { ReactNode } from "react";
import { motion } from "motion/react";
import { rise } from "../lib/motion";

export const GlassCard = ({ children, className = "", label, busy }: { children: ReactNode; className?: string; label?: string; busy?: boolean }) => (
  <motion.section variants={rise} aria-label={label} aria-busy={busy || undefined} className={`card ${className}`}>
    {children}
  </motion.section>
);
