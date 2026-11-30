import type { ComponentProps } from "react";
import { motion } from "motion/react";
import { press, snappy } from "../lib/motion";

export const Button = ({ className = "", ...props }: ComponentProps<typeof motion.button>) => (
  <motion.button type="button" whileTap={press} transition={snappy} className={`btn ${className}`} {...props} />
);
