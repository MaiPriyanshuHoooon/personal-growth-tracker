import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type DragEvent,
} from "react";
import {
  resourceForTask,
  resourcesForPhase,
  type PlanResponse,
  type Task,
} from "@pgt/contracts";
import { ChevronLeft, ChevronRight, Ellipsis } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { Button } from "./Button";
import { GlassCard } from "./GlassCard";
import { UndoToast } from "./UndoToast";
import { ResourceName, topicChips } from "./planParts";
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
  tasks,
  weekStart,
  today,
  bounds,
  onMove,
}: {
  date: string;
  weekday: string;
  tasks: Task[];
  weekStart: string;
  today: string;
  bounds: { min: string; max: string };
  onMove: (id: string, date: string) => void;
}) => {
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
        <time dateTime={date}>{dayLabel(date)}</time>
      </h4>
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
};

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

type SharedDays = { start: string | undefined; days: Days };

const WeekDays = ({ start, shared }: { start: string; shared: SharedDays }) => {
  const isShared = shared.start === start;
  const [fetched, setFetched] = useState<Days | null>(null);

  useEffect(() => {
    if (isShared) return;
    let live = true;
    getTasks(start, addDays(start, 6)).then(
      (range) =>
        live &&
        setFetched(
          Object.fromEntries(range.days.map((day) => [day.date, day.tasks])),
        ),
      () => live && setFetched({}),
    );
    return () => {
      live = false;
    };
  }, [start, isShared]);

  const days = isShared ? shared.days : fetched;

  return (
    <ul className="plan-days" aria-busy={days === null}>
      {Array.from({ length: 7 }, (_, index) => addDays(start, index)).map(
        (date) => (
          <li key={date} className="plan-day">
            <time dateTime={date} className="t-footnote c-2 plan-day-label">
              {dayLabel(date)}
            </time>
            <ul className="plan-tasks">
              {(days?.[date] ?? []).map((task) => (
                <li
                  key={task.id}
                  data-done={task.status === "done" ? "true" : undefined}
                >
                  <span className="t-subhead plan-task-name">{task.title}</span>
                  <span className="t-footnote c-3 num">
                    {" "}
                    · {task.minutes} min
                  </span>
                  {task.detail && (
                    <span className="t-footnote c-3 plan-task-detail">
                      {task.detail}
                    </span>
                  )}
                  <ResourceLabel title={task.title} />
                </li>
              ))}
            </ul>
          </li>
        ),
      )}
    </ul>
  );
};

const RoadmapWeek = ({
  week,
  today,
  shared,
}: {
  week: PlanResponse["weeks"][number];
  today: string;
  shared: SharedDays;
}) => {
  const current = isCurrentWeek(week.startDate, today);
  const [open, setOpen] = useState(current);
  const past = diffDays(today, week.startDate) >= 7;
  return (
    <li
      aria-label={`Week ${week.weekNo}`}
      aria-current={current ? "date" : undefined}
      data-past={past ? "true" : undefined}
      className="week-row"
    >
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className="week-toggle t-subhead"
      >
        <ChevronRight aria-hidden="true" className="week-chevron" />
        <span className="week-name">
          Week {week.weekNo} ·{" "}
          <time dateTime={week.startDate}>{dayLabel(week.startDate)}</time> –{" "}
          <time dateTime={addDays(week.startDate, 6)}>
            {dayLabel(addDays(week.startDate, 6))}
          </time>
          {" · "}
        </span>
        <span className="num week-count">
          {week.doneTasks}/{week.totalTasks}
        </span>
        {current && <span className="week-now t-footnote">This week</span>}
      </button>
      <div
        role="progressbar"
        aria-label={`Week ${week.weekNo} progress`}
        aria-valuemin={0}
        aria-valuemax={week.totalTasks}
        aria-valuenow={week.doneTasks}
        className="week-bar"
      >
        <span
          className="week-bar-fill"
          style={{
            transform: `scaleX(${week.totalTasks ? week.doneTasks / week.totalTasks : 0})`,
          }}
        />
      </div>
      <div className="week-body">
        <ul
          className="topic-list t-subhead"
          aria-label={`Week ${week.weekNo} topics`}
        >
          {topicChips(week.topics).map((topic) => (
            <li key={topic}>{topic}</li>
          ))}
        </ul>
        <ul
          className="t-footnote c-2 week-resources"
          aria-label={`Week ${week.weekNo} resources`}
        >
          {resourcesForPhase(week.phaseNumber).map((resource) => (
            <li key={resource.name}>
              <ResourceName resource={resource} />
            </li>
          ))}
        </ul>
        {open && <WeekDays start={week.startDate} shared={shared} />}
      </div>
    </li>
  );
};

const Overview = ({
  plan,
  today,
  shared,
}: {
  plan: PlanResponse;
  today: string;
  shared: SharedDays;
}) => (
  <GlassCard className="stack-lg plan-roadmap" label="Roadmap">
    <h2 className="t-headline">Roadmap</h2>
    <ul aria-label="Phases" className="phase-list">
      {plan.phases.map((phase) => (
        <li key={phase.number}>
          <section
            aria-label={`Phase ${phase.number}: ${phase.name}`}
            className="phase-section"
          >
            <header className="phase-head">
              <h3 className="t-title3">
                Phase {phase.number}: {phase.name}
              </h3>
              <p className="t-footnote c-3">
                <time dateTime={phase.startDate}>{phase.startDate}</time> to{" "}
                <time dateTime={phase.endDate}>{phase.endDate}</time>
              </p>
              <p className="t-subhead c-2">
                <strong>Targets</strong> {phase.targets}
              </p>
              <p className="t-subhead c-2">
                <strong>Checkpoint</strong> {phase.checkpoint}
              </p>
            </header>
            <ul
              aria-label={`Phase ${phase.number} weeks`}
              className="week-list"
            >
              {plan.weeks
                .filter((week) => week.phaseNumber === phase.number)
                .map((week) => (
                  <RoadmapWeek
                    key={week.weekNo}
                    week={week}
                    today={today}
                    shared={shared}
                  />
                ))}
            </ul>
          </section>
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

  const selected = plan ? (week ?? weekOf(plan, today)) : 0;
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
      alert || null
    );
  }

  return (
    <>
      {alert}
      <GlassCard className="stack-lg" label="Week view">
        <div className="card-head">
          <h3 className="t-headline">
            Week {selected}
            <span className="t-subhead c-3">
              {" "}
              · {plan.weeks[selected - 1]?.topics}
            </span>
          </h3>
          <div className="card-head">
            <button
              type="button"
              aria-label="Previous week"
              disabled={selected <= 1}
              onClick={() => setWeek(selected - 1)}
              className="icon-btn"
            >
              <ChevronLeft aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label="Next week"
              disabled={selected >= plan.weeks.length}
              onClick={() => setWeek(selected + 1)}
              className="icon-btn"
            >
              <ChevronRight aria-hidden="true" />
            </button>
          </div>
        </div>
        <div className="week-grid">
          {WEEKDAYS.map((weekday, index) => {
            const date = addDays(weekStart!, index);
            return (
              <DayColumn
                key={weekday}
                date={date}
                weekday={weekday}
                tasks={days[date] ?? []}
                weekStart={weekStart!}
                today={today}
                bounds={{ min: plan.plan.startDate, max: plan.plan.endDate }}
                onMove={move}
              />
            );
          })}
        </div>
        <div className="card-head">
          <Button onClick={catchUp}>Catch up missed days</Button>
          <p role="status" className="t-subhead c-2">
            {notice}
          </p>
        </div>
      </GlassCard>
      <Overview plan={plan} today={today} shared={{ start: weekStart, days }} />
      <UndoToast
        message={toast?.message ?? null}
        onUndo={() => toast?.undo()}
      />
    </>
  );
};
