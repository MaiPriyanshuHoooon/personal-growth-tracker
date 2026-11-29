import type { ComponentProps } from "react";
import { LiquidGlass } from "./LiquidGlass";
import { press, snappy } from "../lib/motion";

export const Button = ({ className = "", ...props }: ComponentProps<typeof LiquidGlass<"button">>) => (
  <LiquidGlass as="button" type="button" size="sm" refract whileTap={press} transition={snappy} className={`btn ${className}`} {...props} />
);
