import { useState } from "react";
import { Check } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { AppearanceCard } from "./AppearanceCard";
import { Button } from "./Button";
import { CountUp } from "./CountUp";
import { GlassCard } from "./GlassCard";
import { pop, ring } from "../lib/motion";

const rings = [
  { key: "study", label: "Study", value: 75, goal: 120, unit: "min", radius: 60, opacity: 1 },
  { key: "tasks", label: "Tasks", value: 3, goal: 5, unit: "done", radius: 46, opacity: 0.72 },
  { key: "revision", label: "Revision", value: 6, goal: 10, unit: "cards", radius: 32, opacity: 0.48 },
] as const;

const blocks = [
  { id: "recall", title: "Active recall", minutes: 10 },
  { id: "course", title: "Course lesson", minutes: 75 },
  { id: "notes", title: "Write notes", minutes: 5 },
  { id: "skills", title: "Google Skills", minutes: 30 },
] as const;

const due = [
  { id: "bsearch", title: "Binary search", when: "2 days overdue", tone: "bad" },
  { id: "normal", title: "Normalization", when: "Due today", tone: "warn" },
  { id: "tcp", title: "TCP handshake", when: "Due today", tone: "warn" },
] as const;

const HeroCard = () => {
  const reduced = useReducedMotion();
  const summary = rings.map((r) => `${r.label} ${r.value} of ${r.goal} ${r.unit}`).join(", ");

  return (
    <GlassCard className="hero span-2" label="Daily progress">
      <h2 className="t-headline">Today&apos;s focus</h2>
      <div className="hero-body">
        <svg viewBox="0 0 140 140" role="img" aria-label={summary} className="rings">
          <defs>
            <linearGradient id="ring-gradient" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" style={{ stopColor: "var(--tint-strong)" }} />
              <stop offset="1" style={{ stopColor: "var(--tint)" }} />
            </linearGradient>
          </defs>
          <g transform="rotate(-90 70 70)" fill="none" strokeWidth="10" strokeLinecap="round">
            {rings.map((r) => (
              <g key={r.key}>
                <circle cx="70" cy="70" r={r.radius} className="ring-track" />
                <motion.circle
                  cx="70"
                  cy="70"
                  r={r.radius}
                  stroke="url(#ring-gradient)"
                  strokeOpacity={r.opacity}
                  initial={reduced ? false : { pathLength: 0, opacity: 0 }}
                  animate={{ pathLength: r.value / r.goal, opacity: 1 }}
                  transition={ring}
                />
              </g>
            ))}
          </g>
        </svg>
        <ul className="legend">
          {rings.map((r) => (
            <li key={r.key}>
              <span aria-hidden="true" className="legend-dot" style={{ opacity: r.opacity }} />
              <span className="t-subhead legend-label">{r.label}</span>
              <span className="t-title3 legend-value">
                <CountUp value={r.value} />
                <span className="t-footnote legend-goal"> / {r.goal} {r.unit}</span>
              </span>
            </li>
          ))}
        </ul>
      </div>
    </GlassCard>
  );
};

const BlocksCard = () => {
  const [done, setDone] = useState<ReadonlySet<string>>(new Set());
  const all = done.size === blocks.length;

  const toggle = (id: string) =>
    setDone((prev) => {
      const next = new Set(prev);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  return (
    <GlassCard className="stack-lg" label="Today's blocks">
      <div className="card-head">
        <div>
          <h2 className="t-headline">Today&apos;s blocks</h2>
          <p className="t-subhead c-3 num">
            {done.size} of {blocks.length} done
          </p>
        </div>
        <Button onClick={() => setDone(all ? new Set() : new Set(blocks.map((b) => b.id)))}>{all ? "Reset" : "Complete all"}</Button>
      </div>
      <ul className="rows">
        {blocks.map((b) => {
          const checked = done.has(b.id);
          return (
            <li key={b.id}>
              <button type="button" role="checkbox" aria-checked={checked} onClick={() => toggle(b.id)} className="row">
                <span aria-hidden="true" className="tick">
                  <motion.span className="tick-fill" initial={false} animate={{ scale: checked ? 1 : 0.6, opacity: checked ? 1 : 0 }} transition={pop} />
                  <motion.span className="tick-mark" initial={false} animate={{ scale: checked ? 1 : 0.3, opacity: checked ? 1 : 0 }} transition={pop}>
                    <Check strokeWidth={3} />
                  </motion.span>
                </span>
                <span className={`t-callout row-title${checked ? " is-done" : ""}`}>{b.title}</span>
                <span className="t-subhead c-3 num">{b.minutes} min</span>
              </button>
            </li>
          );
        })}
      </ul>
    </GlassCard>
  );
};

const RevisionCard = () => (
  <GlassCard className="stack-lg" label="Due for revision">
    <h2 className="t-headline">Due for revision</h2>
    <ul className="chips">
      {due.map((d) => (
        <li key={d.id} className="chip">
          <span aria-hidden="true" className="chip-dot" style={{ background: `var(--${d.tone})` }} />
          <span>{d.title}</span>
          <span className="c-3">{d.when}</span>
        </li>
      ))}
    </ul>
  </GlassCard>
);

export const TodayPage = () => (
  <>
    <HeroCard />
    <BlocksCard />
    <RevisionCard />
    <AppearanceCard />
  </>
);
