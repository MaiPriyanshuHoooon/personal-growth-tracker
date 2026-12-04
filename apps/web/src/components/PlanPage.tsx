import {
  type DragEvent,
  type KeyboardEvent,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  resourceForTask,
  type PlanResponse,
  type Task,
} from "@pgt/contracts";
import { Ellipsis } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { SkeletonCard } from "./SkeletonCard";
import { Button } from "./Button";
import { GlassCard } from "./GlassCard";
import { UndoToast } from "./UndoToast";
import { ResourceName } from "./planParts";
import {
  ApiError,
  getPlan,
  getTasks,
  moveTask,
  notifyTasksChanged,
  reschedule,
  seedPlan,
} from "../lib/api";
import { WEEKDAYS, addDays, dayLabel, diffDays } from "../lib/dates";
import { snappy } from "../lib/motion";
import "./plan.css";

type Days = Record<string, Task[]>;

const SHORT_WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

const PAGES = [
  ["First week", "First"],
  ["Previous week", "Previous"],
  ["Next week", "Next"],
  ["Last week", "Last"],
] as const;

const GENERIC_FAILURE = "Something went wrong. Try again.";

const weekOf = (plan: PlanResponse, today: string) =>
  Math.min(
    Math.max(Math.floor(diffDays(today, plan.plan.startDate) / 7) + 1, 1),
    plan.weeks.length,
  );

const isCurrentWeek = (startDate: string, today: string) =>
  diffDays(today, startDate) >= 0 && diffDays(today, startDate) < 7;

const withoutTask = (days: Days, id: string): Days =>
  Object.fromEntries(
    Object.entries(days).map(([date, tasks]) => [
      date,
      tasks.filter((task) => task.id !== id),
    ]),
  );

const withTaskOn = (days: Days, task: Task, date: string): Days => ({
  ...withoutTask(days, task.id),
  [date]: [
    ...(withoutTask(days, task.id)[date] ?? []),
    { ...task, plannedDate: date },
  ],
});

const quickTargets = (task: Task, today: string): [string, string][] => [
  ["Tomorrow", addDays(today, 1)],
  ["Next week", addDays(task.plannedDate, 7)],
];

const MoveMenu = ({
  task,
  weekStart,
  today,
  bounds,
  onMove,
}: {
  task: Task;
  weekStart: string;
  today: string;
  bounds: { min: string; max: string };
  onMove: (date: string) => void;
}) => {
  const [open, setOpen] = useState(false);
  const [picking, setPicking] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLUListElement>(null);
  const reduced = useReducedMotion();

  useEffect(() => {
    if (open) menu.current?.querySelector<HTMLButtonElement>("button")?.focus();
  }, [open]);

  const close = () => {
    setOpen(false);
    setPicking(false);
    trigger.current?.focus();
  };

  const step = (direction: number) => {
    const items = [
      ...(menu.current?.querySelectorAll<HTMLButtonElement>("button") ?? []),
    ];
    const index = items.indexOf(document.activeElement as HTMLButtonElement);
    items[(index + direction + items.length) % items.length]?.focus();
  };

  return (
    <div
      className="move"
      onBlur={(event) =>
        open && !event.currentTarget.contains(event.relatedTarget) && close()
      }
    >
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
          {quickTargets(task, today).map(([label, date]) => (
            <li key={label} role="none">
              <button
                type="button"
                role="menuitem"
                className="menu-item"
                onClick={() => (close(), onMove(date))}
              >
                {label}
              </button>
            </li>
          ))}
          <li role="none">
            <button
              type="button"
              role="menuitem"
              className="menu-item"
              onClick={() => setPicking(true)}
            >
              Pick a day…
            </button>
          </li>
          {picking && (
            <li role="none">
              <label className="t-footnote c-2">
                Pick a day
                <input
                  type="date"
                  className="field-control"
                  min={bounds.min}
                  max={bounds.max}
                  defaultValue={task.plannedDate}
                  onChange={(event) =>
                    event.target.value && (close(), onMove(event.target.value))
                  }
                />
              </label>
            </li>
          )}
          {WEEKDAYS.map((weekday, index) => {
            const date = addDays(weekStart, index);
            return date === task.plannedDate ? null : (
              <li key={weekday} role="none">
                <button
                  type="button"
                  role="menuitem"
                  className="menu-item"
                  onClick={() => {
                    close();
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

const DayColumn = ({
  date,
  weekday,
  index,
  tasks,
  weekStart,
  today,
  bounds,
  onMove,
}: {
  date: string;
  weekday: string;
  index: number;
  tasks: Task[];
  weekStart: string;
  today: string;
  bounds: { min: string; max: string };
  onMove: (id: string, date: string) => void;
}) => (
  <section
    role="tabpanel"
    id={`day-panel-${index}`}
    aria-labelledby={`day-tab-${index}`}
    className="day"
  >
    <h4 className="t-title3 day-head">
      <time dateTime={date}>
        {weekday}, {dayLabel(date).split(" ").slice(1).join(" ")}
      </time>
    </h4>
    {tasks.length === 0 && <p className="t-footnote c-3">Nothing planned</p>}
    <ul className="day-list">
      {tasks.map((task) => (
        <li
          key={task.id}
          draggable
          onDragStart={(event) =>
            event.dataTransfer.setData("text/plain", task.id)
          }
          className="plan-task"
        >
          <span
            className={`t-subhead plan-task-title${task.status === "done" ? " is-done" : ""}`}
          >
            {task.title}
          </span>
          <span className="t-footnote c-3 num">{task.minutes} min</span>
          {task.detail && (
            <span className="t-footnote c-3 plan-task-detail">
              {task.detail}
            </span>
          )}
          <ResourceLabel title={task.title} />
          <MoveMenu
            task={task}
            weekStart={weekStart}
            today={today}
            bounds={bounds}
            onMove={(target) => onMove(task.id, target)}
          />
        </li>
      ))}
    </ul>
  </section>
);

const ResourceLabel = ({ title }: { title: string }) => {
  const resource = resourceForTask(title);
  return (
    resource && (
      <span className="t-footnote c-3 plan-task-resource">
        <ResourceName resource={resource} />
      </span>
    )
  );
};

export const PlanPage = ({ today }: { today: string }) => {
  const [plan, setPlan] = useState<PlanResponse | null>(null);
  const [missing, setMissing] = useState(false);
  const [week, setWeek] = useState<number | null>(null);
  const [pickedDay, setPickedDay] = useState<number | null>(null);
  const [dragOver, setDragOver] = useState<number | null>(null);
  const [days, setDays] = useState<Days>({});
  const [refresh, setRefresh] = useState(0);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [toast, setToast] = useState<{
    message: string;
    undo: () => void;
  } | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const daysRef = useRef<Days>({});
  daysRef.current = days;

  useEffect(() => {
    let live = true;
    getPlan().then(
      (next) => live && (setPlan(next), setMissing(false)),
      (failure: unknown) =>
        live &&
        (failure instanceof ApiError && failure.status === 404
          ? setMissing(true)
          : setError("Couldn't load your plan. Try again in a moment.")),
    );
    return () => {
      live = false;
    };
  }, [refresh]);

  const selected = plan ? Math.min(week ?? weekOf(plan, today), plan.weeks.length) : 0;
  const weekStart = plan?.weeks[selected - 1]?.startDate;

  useEffect(() => {
    if (!weekStart) return;
    let live = true;
    getTasks(weekStart, addDays(weekStart, 6)).then(
      (range) =>
        live &&
        setDays(
          Object.fromEntries(range.days.map((day) => [day.date, day.tasks])),
        ),
      () => live && setError("Couldn't load that week. Try again in a moment."),
    );
    return () => {
      live = false;
    };
  }, [weekStart, refresh]);

  const seed = useCallback(() => {
    setError("");
    seedPlan().then(setPlan, () =>
      setError("Couldn't load the roadmap. Try again in a moment."),
    );
  }, []);

  useEffect(() => () => clearTimeout(toastTimer.current), []);

  const move = (id: string, date: string, quiet = false) => {
    const before = daysRef.current;
    const task = Object.values(before)
      .flat()
      .find((candidate) => candidate.id === id);
    if (!task || task.plannedDate === date) return;
    setError("");
    setDays(withTaskOn(before, task, date));
    clearTimeout(toastTimer.current);
    setToast(
      quiet
        ? null
        : {
            message: `Moved to ${dayLabel(date)}`,
            undo: () => (setToast(null), move(id, task.plannedDate, true)),
          },
    );
    if (!quiet) toastTimer.current = setTimeout(() => setToast(null), 5000);
    moveTask(id, { plannedDate: date }).then(
      notifyTasksChanged,
      (failure: unknown) => {
        setDays((current) => withTaskOn(current, task, task.plannedDate));
        setToast(null);
        setError(
          failure instanceof ApiError && failure.status === 409
            ? failure.title
            : GENERIC_FAILURE,
        );
      },
    );
  };

  const catchUp = () => {
    setError("");
    setNotice("");
    reschedule().then(
      ({ moved }) => {
        setNotice(`Moved ${moved} ${moved === 1 ? "task" : "tasks"}`);
        setRefresh((value) => value + 1);
        notifyTasksChanged();
      },
      () => setError("Couldn't catch up. Try again."),
    );
  };

  const alert = error && (
    <p role="alert" className="field-error t-subhead">
      {error}
    </p>
  );

  if (!plan) {
    return missing ? (
      <>
        {alert}
        <GlassCard className="stack-lg" label="Roadmap">
          <h2 className="t-headline">Roadmap</h2>
          <p className="t-subhead c-2">
            Start from the 34-week plan and adjust it as you go.
          </p>
          <Button onClick={seed}>Load my 34-week roadmap</Button>
        </GlassCard>
      </>
    ) : (
      alert || <SkeletonCard className="skeleton-plan" lines={4} />
    );
  }

  if (!plan.weeks.length)
    return (
      <>
        {alert}
        <GlassCard className="stack-lg" label="Roadmap">
          <h2 className="t-headline">Roadmap</h2>
          <p className="t-subhead c-2">No weeks yet. Add one in Customize.</p>
        </GlassCard>
      </>
    );

  const lastWeek = plan.weeks.length;
  const targets = [1, selected - 1, selected + 1, lastWeek];
  const disabled = [selected <= 1, selected <= 1, selected >= lastWeek, selected >= lastWeek];
  const weekData = plan.weeks[selected - 1]!;
  const phase = plan.phases.find((item) => item.number === weekData.phaseNumber);
  const current = isCurrentWeek(weekData.startDate, today);
  const dayIndex = pickedDay ?? (current ? diffDays(today, weekData.startDate) : 0);
  const dates = WEEKDAYS.map((_, index) => addDays(weekStart!, index));

  const goToWeek = (target: number) => {
    setPickedDay(dayIndex);
    setWeek(target);
  };

  const pageButton = (index: number) => {
    const [label, text] = PAGES[index]!;
    return (
      <button
        key={label}
        type="button"
        aria-label={label}
        disabled={disabled[index]}
        onClick={() => goToWeek(targets[index]!)}
        className="pager-btn t-subhead"
      >
        {text}
      </button>
    );
  };

  const onTabKey = (event: KeyboardEvent<HTMLDivElement>) => {
    const next = {
      ArrowRight: (dayIndex + 1) % 7,
      ArrowLeft: (dayIndex + 6) % 7,
      Home: 0,
      End: 6,
    }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    setPickedDay(next);
    document.getElementById(`day-tab-${next}`)?.focus();
  };

  const dropOn = (event: DragEvent, date: string) => {
    event.preventDefault();
    setDragOver(null);
    const id = event.dataTransfer.getData("text/plain");
    if (id) move(id, date);
  };

  return (
    <>
      {alert}
      {phase && (
        <p className="t-subhead c-2 phase-line">
          Phase {phase.number} · {phase.name}
        </p>
      )}
      <GlassCard className="stack-lg plan-roadmap" label="Roadmap">
        <div className="card-head">
          <h3 className="t-title3" aria-current={current ? "date" : undefined}>
            Week {selected}
          </h3>
          <nav aria-label="Roadmap pages" className="pager">
            {[0, 1].map(pageButton)}
            <p aria-live="polite" className="pager-status t-subhead c-2 num">
              Week {selected} of {lastWeek}
            </p>
            {[2, 3].map(pageButton)}
          </nav>
        </div>
        <div
          role="tablist"
          aria-label="Days"
          className="day-tabs"
          onKeyDown={onTabKey}
        >
          {dates.map((date, index) => (
            <button
              key={date}
              id={`day-tab-${index}`}
              type="button"
              role="tab"
              aria-selected={index === dayIndex}
              aria-controls={`day-panel-${index}`}
              aria-label={`${WEEKDAYS[index]}, ${dayLabel(date).split(" ").slice(1).join(" ")}`}
              tabIndex={index === dayIndex ? 0 : -1}
              data-over={dragOver === index}
              className="day-tab t-subhead"
              onClick={() => setPickedDay(index)}
              onDragOver={(event) => (event.preventDefault(), setDragOver(index))}
              onDragLeave={() => setDragOver(null)}
              onDrop={(event) => dropOn(event, date)}
            >
              {SHORT_WEEKDAYS[index]}
            </button>
          ))}
        </div>
        <DayColumn
          date={dates[dayIndex]!}
          weekday={WEEKDAYS[dayIndex]!}
          index={dayIndex}
          tasks={days[dates[dayIndex]!] ?? []}
          weekStart={weekStart!}
          today={today}
          bounds={{ min: plan.plan.startDate, max: plan.plan.endDate }}
          onMove={move}
        />
        <div className="card-head">
          <Button onClick={catchUp}>Catch up missed days</Button>
          <p role="status" className="t-subhead c-2">
            {notice}
          </p>
        </div>
      </GlassCard>
      <UndoToast
        message={toast?.message ?? null}
        onUndo={() => toast?.undo()}
      />
    </>
  );
};
