import { useState } from "react";
import { CalendarDays, CalendarRange, Ellipsis, Layers, LineChart, type LucideIcon } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { AppearanceCard } from "./AppearanceCard";
import { snappy } from "../lib/motion";

const pages: { title: string; icon: LucideIcon }[] = [
  { title: "Today", icon: CalendarDays },
  { title: "Plan", icon: CalendarRange },
  { title: "Revise", icon: Layers },
  { title: "Insights", icon: LineChart },
  { title: "More", icon: Ellipsis },
];

export const AppShell = () => {
  const [current, setCurrent] = useState("Today");
  const reduceMotion = useReducedMotion();
  const spring = reduceMotion ? { duration: 0 } : snappy;

  return (
    <div className="min-h-dvh md:flex">
      <nav
        aria-label="Primary"
        className="glass fixed inset-x-0 bottom-0 z-10 flex justify-around rounded-none border-x-0 border-b-0 px-2 pt-1 pb-[max(4px,env(safe-area-inset-bottom))] md:sticky md:top-0 md:h-dvh md:w-60 md:shrink-0 md:flex-col md:justify-start md:gap-1 md:rounded-none md:border-y-0 md:border-l-0 md:p-4"
      >
        {pages.map(({ title, icon: Icon }) => {
          const active = title === current;
          return (
            <motion.button
              key={title}
              type="button"
              aria-current={active ? "page" : undefined}
              onClick={() => setCurrent(title)}
              whileTap={{ scale: reduceMotion ? 1 : 0.94 }}
              transition={spring}
              className={`relative flex min-h-11 min-w-11 flex-1 flex-col items-center justify-center gap-0.5 rounded-[var(--radius-sm)] px-2 text-[11px] font-medium md:flex-none md:flex-row md:justify-start md:gap-3 md:px-3 md:text-[15px] ${
                active ? "text-on-accent" : "text-ink-secondary"
              }`}
            >
              {active && (
                <motion.span
                  layoutId="active-tab"
                  transition={spring}
                  aria-hidden="true"
                  className="btn-accent absolute inset-0 rounded-[var(--radius-sm)]"
                />
              )}
              <Icon aria-hidden="true" className="relative size-6 md:size-5" />
              <span className="relative">{title}</span>
            </motion.button>
          );
        })}
      </nav>

      <main className="mx-auto w-full max-w-2xl px-4 pt-8 pb-28 md:px-8 md:pb-8">
        <h1 className="mb-6 text-[34px] leading-[41px] font-bold tracking-[-0.02em]">{current}</h1>
        <AppearanceCard />
      </main>
    </div>
  );
};
