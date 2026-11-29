import type { ReactNode } from "react";

export const GlassCard = ({ children, className = "" }: { children: ReactNode; className?: string }) => (
  <section className={`glass p-4 ${className}`}>{children}</section>
);
