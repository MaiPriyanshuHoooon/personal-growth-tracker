import type { InsightsCharts, InsightsSummary } from "@pgt/contracts";
import { addDays } from "../lib/dates";
import { plural } from "./format";
import "./insights.css";

const WIDTH = 320;
const HEIGHT = 120;
const PAD = 8;

const cumulative = (values: number[]) => values.reduce<number[]>((sums, value) => [...sums, (sums.at(-1) ?? 0) + value], [0]);

const pathFor = (values: number[], max: number) =>
  values
    .map((value, index) => {
      const x = PAD + (index / Math.max(values.length - 1, 1)) * (WIDTH - PAD * 2);
      const y = HEIGHT - PAD - (value / max) * (HEIGHT - PAD * 2);
      return `${index === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join(" ");

export const ForecastChart = ({ weeks }: { weeks: InsightsCharts["planVsActual"] }) => {
  const planned = cumulative(weeks.map((week) => week.plannedMin));
  const done = cumulative(weeks.map((week) => week.doneMin));
  const max = Math.max(planned.at(-1) ?? 0, done.at(-1) ?? 0, 1);
  return (
    <div className="forecast-chart">
      <svg
        role="img"
        aria-label={`Planned versus done minutes over the plan: planned ${planned.at(-1)} min, done ${done.at(-1)} min`}
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        preserveAspectRatio="none"
        className="forecast-svg"
      >
        <line x1={PAD} x2={WIDTH - PAD} y1={HEIGHT - PAD} y2={HEIGHT - PAD} stroke="var(--hairline)" strokeWidth="1" />
        <path d={pathFor(planned.length > 1 ? planned : [0, 0], max)} fill="none" stroke="var(--data)" strokeWidth="2" strokeDasharray="4 4" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
        <path d={pathFor(done.length > 1 ? done : [0, 0], max)} fill="none" stroke="var(--tint)" strokeWidth="3" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
      </svg>
      <p className="t-footnote c-3">Dashed is planned, solid is done, in minutes added up week by week.</p>
    </div>
  );
};

const RING_RADIUS = 28;
const RING_LENGTH = 2 * Math.PI * RING_RADIUS;

export const StreakGraphics = ({ streak, today }: { streak: InsightsSummary["streak"]; today: string }) => {
  const states = new Map(streak.states.map((entry) => [entry.date, entry.state]));
  const share = Math.min(streak.current / Math.max(streak.longest, 1), 1);
  return (
    <div className="streak-graphics">
      <svg
        role="img"
        aria-label={`Current ${plural(streak.current, "day")}, best ${plural(streak.longest, "day")}`}
        viewBox="0 0 72 72"
        className="streak-ring"
      >
        <circle cx="36" cy="36" r={RING_RADIUS} fill="none" stroke="var(--data-soft)" strokeWidth="8" />
        <circle
          cx="36"
          cy="36"
          r={RING_RADIUS}
          fill="none"
          stroke="var(--tint)"
          strokeWidth="8"
          strokeLinecap="round"
          strokeDasharray={RING_LENGTH}
          strokeDashoffset={RING_LENGTH * (1 - share)}
          transform="rotate(-90 36 36)"
        />
      </svg>
      <ul aria-label="Last 30 days" className="streak-strip">
        {Array.from({ length: 30 }, (_, index) => addDays(today, index - 29)).map((date) => (
          <li key={date} data-state={states.get(date) ?? "none"} title={`${date}: ${states.get(date) ?? "no activity"}`} />
        ))}
      </ul>
    </div>
  );
};
