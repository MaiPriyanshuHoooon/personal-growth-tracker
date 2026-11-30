import { useCallback, useEffect, useRef, useState, type DragEvent } from "react";
import type { PlanResponse, Task } from "@pgt/contracts";
import { ChevronLeft, ChevronRight, Ellipsis } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { Button } from "./Button";
import { GlassCard } from "./GlassCard";
import { ApiError, getPlan, getToday, moveTask, reschedule, seedPlan } from "../lib/api";
import { WEEKDAYS, addDays, diffDays } from "../lib/dates";
import { snappy } from "../lib/motion";

type Days = Record<string, Task[]>;

const GENERIC_FAILURE = "Something went wrong. Try again.";

const weekOf = (plan: PlanResponse, today: string) =>
  Math.min(Math.max(Math.floor(diffDays(today, plan.plan.startDate) / 7) + 1, 1), plan.weeks.length);

const isCurrentWeek = (startDate: string, today: string) => diffDays(today, startDate) >= 0 && diffDays(today, startDate) < 7;

const withoutTask = (days: Days, id: string): Days =>
  Object.fromEntries(Object.entries(days).map(([date, tasks]) => [date, tasks.filter((task) => task.id !== id)]));

const withTaskOn = (days: Days, task: Task, date: string): Days => ({
  ...withoutTask(days, task.id),
  [date]: [...(withoutTask(days, task.id)[date] ?? []), { ...task, plannedDate: date }],
});

const MoveMenu = ({ task, weekStart, onMove }: { task: Task; weekStart: string; onMove: (date: string) => void }) => {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLUListElement>(null);
  const reduced = useReducedMotion();

  useEffect(() => {
    if (open) menu.current?.querySelector<HTMLButtonElement>("button")?.focus();
  }, [open]);

  const close = () => {
    setOpen(false);
    trigger.current?.focus();
  };

  const step = (direction: number) => {
    const items = [...(menu.current?.querySelectorAll<HTMLButtonElement>("button") ?? [])];
    const index = items.indexOf(document.activeElement as HTMLButtonElement);
    items[(index + direction + items.length) % items.length]?.focus();
  };

  return (
    <div className="move" onBlur={(event) => open && !event.currentTarget.contains(event.relatedTarget) && setOpen(false)}>
      <button
        ref={trigger}
        type="button"
        aria-label={`Move ${task.title}`}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className="icon-btn"
      >
        <Ellipsis aria-hidden="true" />
      </button>
      {open && (
        <motion.ul
          ref={menu}
          role="menu"
          aria-label={`Move ${task.title}`}
          className="menu"
          initial={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.96 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={snappy}
          onKeyDown={(event) => {
            if (event.key === "Escape") close();
            if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
            event.preventDefault();
            step(event.key === "ArrowDown" ? 1 : -1);
          }}
        >
          {WEEKDAYS.map((weekday, index) => {
            const date = addDays(weekStart, index);
            return date === task.plannedDate ? null : (
              <li key={weekday} role="none">
                <button
                  type="button"
                  role="menuitem"
                  className="menu-item"
                  onClick={() => {
                    setOpen(false);
                    onMove(date);
                  }}
                >
                  Move to {weekday}
                </button>
              </li>
            );
          })}
        </motion.ul>
      )}
    </div>
  );
};

const DayColumn = ({ date, weekday, tasks, weekStart, onMove }: { date: string; weekday: string; tasks: Task[]; weekStart: string; onMove: (id: string, date: string) => void }) => {
  const [over, setOver] = useState(false);

  const drop = (event: DragEvent) => {
    event.preventDefault();
    setOver(false);
    const id = event.dataTransfer.getData("text/plain");
    if (id) onMove(id, date);
  };

  return (
    <section
      aria-label={weekday}
      data-over={over}
      className="day"
      onDragOver={(event) => (event.preventDefault(), setOver(true))}
      onDragLeave={() => setOver(false)}
      onDrop={drop}
    >
      <h4 className="t-footnote c-2 day-head">
        <span aria-hidden="true">{weekday.slice(0, 3)} </span>
        <time dateTime={date}>{date.slice(5)}</time>
      </h4>
      <ul className="day-list">
        {tasks.map((task) => (
          <li key={task.id} draggable onDragStart={(event) => event.dataTransfer.setData("text/plain", task.id)} className="plan-task">
            <span className={`t-subhead plan-task-title${task.status === "done" ? " is-done" : ""}`}>{task.title}</span>
            <span className="t-footnote c-3 num">{task.minutes} min</span>
            <MoveMenu task={task} weekStart={weekStart} onMove={(target) => onMove(task.id, target)} />
          </li>
        ))}
      </ul>
    </section>
  );
};

const Overview = ({ plan, today, selected, onSelect }: { plan: PlanResponse; today: string; selected: number; onSelect: (week: number) => void }) => (
  <GlassCard className="stack-lg span-2" label="Roadmap">
    <h2 className="t-headline">Roadmap</h2>
    <ul aria-label="Phases" className="rows">
      {plan.phases.map((phase) => (
        <li key={phase.number} className="phase">
          <span className="t-callout">
            Phase {phase.number}: {phase.name}
          </span>
          <span className="t-footnote c-3">
            <time dateTime={phase.startDate}>{phase.startDate}</time> to <time dateTime={phase.endDate}>{phase.endDate}</time>
          </span>
        </li>
      ))}
    </ul>
    <ul aria-label="Checkpoints" className="rows">
      {plan.checkpoints.map((checkpoint) => (
        <li key={checkpoint.date} className="phase">
          <span className="t-subhead">{checkpoint.title}</span>
          <time dateTime={checkpoint.date} className="t-footnote c-3">
            {checkpoint.date}
          </time>
        </li>
      ))}
    </ul>
    <ul aria-label="Weeks" className="weeks">
      {plan.weeks.map((week) => (
        <li key={week.weekNo} aria-current={isCurrentWeek(week.startDate, today) ? "date" : undefined} className="week-item">
          <button type="button" aria-pressed={week.weekNo === selected} onClick={() => onSelect(week.weekNo)} className="week-btn t-footnote">
            Week {week.weekNo}
          </button>
        </li>
      ))}
    </ul>
  </GlassCard>
);

export const PlanPage = ({ today }: { today: string }) => {
  const [plan, setPlan] = useState<PlanResponse | null>(null);
  const [missing, setMissing] = useState(false);
  const [week, setWeek] = useState<number | null>(null);
  const [days, setDays] = useState<Days>({});
  const [refresh, setRefresh] = useState(0);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const daysRef = useRef<Days>({});
  daysRef.current = days;

  useEffect(() => {
    let live = true;
    getPlan().then(
      (next) => live && (setPlan(next), setMissing(false)),
      (failure: unknown) => live && (failure instanceof ApiError && failure.status === 404 ? setMissing(true) : setError("Couldn't load your plan. Try again in a moment.")),
    );
    return () => {
      live = false;
    };
  }, [refresh]);

  const selected = plan ? (week ?? weekOf(plan, today)) : 0;
  const weekStart = plan?.weeks[selected - 1]?.startDate;

  useEffect(() => {
    if (!weekStart) return;
    let live = true;
    Promise.all(Array.from({ length: 7 }, (_, i) => getToday(addDays(weekStart, i)))).then(
      (responses) => live && setDays(Object.fromEntries(responses.map((response) => [response.date, response.tasks]))),
      () => live && setError("Couldn't load that week. Try again in a moment."),
    );
    return () => {
      live = false;
    };
  }, [weekStart, refresh]);

  const seed = useCallback(() => {
    setError("");
    seedPlan().then(setPlan, () => setError("Couldn't load the roadmap. Try again in a moment."));
  }, []);

  const move = (id: string, date: string) => {
    const before = daysRef.current;
    const task = Object.values(before).flat().find((candidate) => candidate.id === id);
    if (!task || task.plannedDate === date) return;
    setError("");
    setDays(withTaskOn(before, task, date));
    moveTask(id, { plannedDate: date }).catch((failure: unknown) => {
      setDays((current) => withTaskOn(current, task, task.plannedDate));
      setError(failure instanceof ApiError && failure.status === 409 ? failure.title : GENERIC_FAILURE);
    });
  };

  const catchUp = () => {
    setError("");
    setNotice("");
    reschedule().then(
      ({ moved }) => {
        setNotice(`Moved ${moved} ${moved === 1 ? "task" : "tasks"}`);
        setRefresh((value) => value + 1);
      },
      () => setError("Couldn't catch up. Try again."),
    );
  };

  const alert = error && (
    <p role="alert" className="field-error t-subhead span-2">
      {error}
    </p>
  );

  if (!plan) {
    return missing ? (
      <>
        {alert}
        <GlassCard className="stack-lg span-2" label="Roadmap">
          <h2 className="t-headline">Roadmap</h2>
          <p className="t-subhead c-2">Start from the 34-week plan and adjust it as you go.</p>
          <Button onClick={seed}>Load my 34-week roadmap</Button>
        </GlassCard>
      </>
    ) : (
      alert || null
    );
  }

  return (
    <>
      {alert}
      <GlassCard className="stack-lg span-2" label="Week view">
        <div className="card-head">
          <h3 className="t-headline">
            Week {selected}
            <span className="t-subhead c-3"> · {plan.weeks[selected - 1]?.topics}</span>
          </h3>
          <div className="card-head">
            <button type="button" aria-label="Previous week" disabled={selected <= 1} onClick={() => setWeek(selected - 1)} className="icon-btn">
              <ChevronLeft aria-hidden="true" />
            </button>
            <button type="button" aria-label="Next week" disabled={selected >= plan.weeks.length} onClick={() => setWeek(selected + 1)} className="icon-btn">
              <ChevronRight aria-hidden="true" />
            </button>
          </div>
        </div>
        <div className="week-grid">
          {WEEKDAYS.map((weekday, index) => {
            const date = addDays(weekStart!, index);
            return <DayColumn key={weekday} date={date} weekday={weekday} tasks={days[date] ?? []} weekStart={weekStart!} onMove={move} />;
          })}
        </div>
        <div className="card-head">
          <Button onClick={catchUp}>Catch up missed days</Button>
          <p role="status" className="t-subhead c-2">
            {notice}
          </p>
        </div>
      </GlassCard>
      <Overview plan={plan} today={today} selected={selected} onSelect={setWeek} />
    </>
  );
};
