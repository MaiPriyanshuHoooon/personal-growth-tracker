import type { ReactNode } from "react";

export const GlassCard = ({ children, className = "" }: { children: ReactNode; className?: string }) => (
  <section className={`glass rounded-card p-4 ${className}`}>{children}</section>
);
