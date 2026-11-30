import { useEffect, useRef, useState } from "react";
import type { ActivityDay, ActivityDayResponse } from "@pgt/contracts";
import { GlassCard } from "./GlassCard";
import { getActivity, getActivityDay } from "../lib/api";
import { addDays, mondayIndex } from "../lib/dates";
import { HEATMAP_DAYS, heatmapDays, levelFor } from "../lib/heatmap";

const LOAD_FAILED = "Couldn't load your activity. Try again in a moment.";
const DAY_FAILED = "Couldn't load that day. Try again in a moment.";

const DayDetails = ({ date, view }: { date: string; view: ActivityDayResponse | null }) => (
  <section aria-label="Day details" aria-busy={view === null} className="stack-lg heatmap-details">
    <h3 className="t-subhead">
      <time dateTime={date}>{date}</time>
      {view && (
        <span className="c-3">
          {" "}
          · {view.day.doneMinutes} of {view.day.plannedMinutes} min done
        </span>
      )}
    </h3>
    {view &&
      (view.tasks.length === 0 ? (
        <p className="t-subhead c-2">No tasks on this day</p>
      ) : (
        <ul className="rows">
          {view.tasks.map((task) => (
            <li key={task.id} className="day-task">
              <span className={`t-callout row-title${task.status === "done" ? " is-done" : ""}`}>{task.title}</span>
              <span className="t-subhead c-3 num">{task.minutes} min</span>
            </li>
          ))}
        </ul>
      ))}
  </section>
);

export const Heatmap = ({ today }: { today: string }) => {
  const [minutesByDate, setMinutesByDate] = useState<Map<string, number>>(new Map());
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState<string | null>(null);
  const [view, setView] = useState<ActivityDayResponse | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const latest = useRef<string | null>(null);
  const days = heatmapDays(today);

  useEffect(() => {
    let live = true;
    getActivity(addDays(today, 1 - HEATMAP_DAYS), today).then(
      (rows: ActivityDay[]) => {
        if (!live) return;
        setMinutesByDate(new Map(rows.map((row) => [row.date, row.doneMinutes])));
        setLoaded(true);
      },
      () => live && setError(LOAD_FAILED),
    );
    return () => {
      live = false;
    };
  }, [today]);

  useEffect(() => {
    if (loaded && scroller.current) scroller.current.scrollLeft = scroller.current.scrollWidth;
  }, [loaded]);

  const choose = (date: string) => {
    latest.current = date;
    setSelected(date);
    setView(null);
    setError("");
    getActivityDay(date).then(
      (next) => latest.current === date && setView(next),
      () => latest.current === date && setError(DAY_FAILED),
    );
  };

  return (
    <GlassCard className="stack-lg span-2" label="Activity">
      <h2 className="t-headline">Activity</h2>
      {error && (
        <p role="alert" className="field-error t-subhead">
          {error}
        </p>
      )}
      {loaded && (
        <div ref={scroller} className="heatmap-scroll">
          <div role="group" aria-label="Activity heatmap" className="heatmap">
            {Array.from({ length: mondayIndex(days[0]!) }, (_, i) => (
              <span key={`pad-${i}`} aria-hidden="true" className="heatmap-pad" />
            ))}
            {days.map((date) => {
              const minutes = minutesByDate.get(date) ?? 0;
              return (
                <button
                  key={date}
                  type="button"
                  aria-label={`${date}: ${minutes} min`}
                  aria-pressed={selected === date}
                  data-level={levelFor(minutes)}
                  onClick={() => choose(date)}
                  className="heatmap-cell"
                />
              );
            })}
          </div>
        </div>
      )}
      {selected && <DayDetails date={selected} view={view} />}
    </GlassCard>
  );
};
