import { useTheme } from "./useTheme";

const prefersReducedMotion = () => typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export const useMotionAllowed = () => {
  const { motion } = useTheme();
  return () => motion === "full" && !prefersReducedMotion();
};
