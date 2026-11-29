import type { ReactNode } from "react";
import { motion } from "motion/react";
import { rise } from "../lib/motion";

export const GlassCard = ({ children, className = "", label }: { children: ReactNode; className?: string; label?: string }) => (
  <motion.section variants={rise} aria-label={label} className={`card ${className}`}>
    {children}
  </motion.section>
);
