import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { TaskCreate, resourceForTask, type ActivityDay, type Card, type Task, type TodayResponse, type Track } from "@pgt/contracts";
import { Check } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { Button } from "./Button";
import { CountUp } from "./CountUp";
import { GlassCard } from "./GlassCard";
import { SkeletonCard } from "./SkeletonCard";
import { TextField } from "./TextField";
import { UndoToast } from "./UndoToast";
import { Celebration, TickBurst } from "../delight/Celebrations";
import { StreakFlame } from "../delight/StreakFlame";
import { currentStreak } from "../delight/streak";
import { TASKS_CHANGED, completeTask, createTask, getActivity, getDue, getTasks, getToday, listTracks, uncompleteTask } from "../lib/api";
import { addDays, dayLabel, diffDays, mondayIndex } from "../lib/dates";
import { useMotionAllowed } from "../lib/useMotionAllowed";
import { useTheme } from "../lib/useTheme";
import { pop, ring } from "../lib/motion";

type Totals = TodayResponse["totals"];

const totalsOf = (tasks: Task[]): Totals => {
  const done = tasks.filter((task) => task.status === "done");
  return {
    plannedMinutes: tasks.reduce((sum, task) => sum + task.minutes, 0),
    doneMinutes: done.reduce((sum, task) => sum + task.minutes, 0),
    doneCount: done.length,
    totalCount: tasks.length,
  };
};

const fraction = (value: number, goal: number) => (goal > 0 ? value / goal : 0);

const HeroCard = ({ totals, streak, animated }: { totals: Totals; streak: number; animated: boolean }) => {
  const reduced = useReducedMotion();
  const rings = [
    { key: "study", label: "Study", value: totals.doneMinutes, goal: totals.plannedMinutes, unit: "min", radius: 60, opacity: 1 },
    { key: "tasks", label: "Tasks", value: totals.doneCount, goal: totals.totalCount, unit: "done", radius: 46, opacity: 0.72 },
  ];
  const summary = rings.map((r) => `${r.label} ${r.value} of ${r.goal} ${r.unit}`).join(", ");

  return (
    <GlassCard className="hero" label="Daily progress">
      <div className="card-head">
        <h2 className="t-headline">Today&apos;s focus</h2>
        <StreakFlame days={streak} animated={animated} />
      </div>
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
                {r.value > 0 && (
                  <motion.circle
                    cx="70"
                    cy="70"
                    r={r.radius}
                    stroke="url(#ring-gradient)"
                    strokeOpacity={r.opacity}
                    initial={reduced ? false : { pathLength: 0, opacity: 0 }}
                    animate={{ pathLength: fraction(r.value, r.goal), opacity: 1 }}
                    transition={ring}
                  />
                )}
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

const ResourceLine = ({ title }: { title: string }) => {
  const resource = resourceForTask(title);
  return resource && <span className="t-footnote c-3">{resource.name}</span>;
};

const weekOfDays = (today: string) => Array.from({ length: 7 }, (_, index) => addDays(today, index - mondayIndex(today)));

const WeekStrip = ({ today, selected, onSelect }: { today: string; selected: string; onSelect: (date: string) => void }) => {
  const days = weekOfDays(today);
  const focusSibling = (event: KeyboardEvent<HTMLButtonElement>, offset: number) => {
    const buttons = [...(event.currentTarget.closest("ul")?.querySelectorAll("button") ?? [])];
    buttons[buttons.indexOf(event.currentTarget) + offset]?.focus();
  };
  return (
    <ul aria-label="Week" className="week-strip">
      {days.map((date) => {
        const [weekday = ""] = dayLabel(date).split(" ");
        return (
          <li key={date}>
            <button
              type="button"
              aria-label={new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(`${date}T00:00:00Z`)).replace(",", "")}
              aria-current={date === today ? "date" : undefined}
              aria-pressed={date === selected}
              className="week-pill"
              onClick={() => onSelect(date)}
              onKeyDown={(event) => {
                if (event.key === "ArrowRight") focusSibling(event, 1);
                if (event.key === "ArrowLeft") focusSibling(event, -1);
              }}
            >
              <span className="t-footnote">{weekday}</span>
              <span className="t-headline num">{Number(date.slice(8))}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
};

const OtherDay = ({ date, onBack }: { date: string; onBack: () => void }) => {
  const [tasks, setTasks] = useState<Task[] | null>(null);
  useEffect(() => {
    let live = true;
    setTasks(null);
    getTasks(date, date).then(
      (range) => live && setTasks(range.days[0]?.tasks ?? []),
      () => live && setTasks([]),
    );
    return () => {
      live = false;
    };
  }, [date]);
  return (
    <GlassCard className="stack-lg" label="Day view">
      <div className="card-head">
        <h2 className="t-headline">
          <time dateTime={date}>{dayLabel(date)}</time>
        </h2>
        <Button onClick={onBack}>Back to today</Button>
      </div>
      {tasks?.length === 0 && <p className="t-subhead c-2">Nothing planned</p>}
      <ul className="rows" aria-busy={tasks === null}>
        {(tasks ?? []).map((task) => (
          <li key={task.id} className="row">
            <span className="row-text">
              <span className={`t-callout row-title${task.status === "done" ? " is-done" : ""}`}>{task.title}</span>
              {task.detail && <span className="t-footnote c-3">{task.detail}</span>}
              <ResourceLine title={task.title} />
            </span>
            <span className="t-subhead c-3 num">{task.minutes} min</span>
          </li>
        ))}
      </ul>
    </GlassCard>
  );
};

const NextUp = ({ task, onDone }: { task: Task | undefined; onDone: (task: Task) => void }) => (
  <GlassCard className="next-up" label="Next up">
    <h2 className="t-footnote c-2">Next up</h2>
    {task ? (
      <div className="card-head">
        <div className="row-text">
          <span className="t-title3">{task.title}</span>
          {task.detail && <span className="t-subhead c-2">{task.detail}</span>}
          <ResourceLine title={task.title} />
          <span className="t-subhead c-3 num">{task.minutes} min</span>
        </div>
        <Button onClick={() => onDone(task)}>Done</Button>
      </div>
    ) : (
      <p className="t-subhead c-2">Nothing left for today</p>
    )}
  </GlassCard>
);

const QuickAdd = ({ date, tracks, onCreated, onFailed }: { date: string; tracks: Track[]; onCreated: (task: Task) => void; onFailed: () => void }) => {
  const [title, setTitle] = useState("");
  const [minutes, setMinutes] = useState("30");
  const [trackId, setTrackId] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const titleRef = useRef<HTMLInputElement>(null);
  const selectedTrack = trackId || tracks[0]?.id || "";

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const parsed = TaskCreate.safeParse({ trackId: selectedTrack, plannedDate: date, title, minutes: Number(minutes) });
    if (!parsed.success) {
      setError("Add a title up to 120 characters and 1 to 600 minutes.");
      titleRef.current?.focus();
      return;
    }
    setError("");
    setSaving(true);
    try {
      onCreated(await createTask(parsed.data));
    } catch {
      onFailed();
    } finally {
      setSaving(false);
    }
  };

  return (
    <form aria-label="Quick add" onSubmit={submit} noValidate className="stack-lg">
      <TextField ref={titleRef} label="Title" value={title} onChange={(event) => setTitle(event.target.value)} error={error} autoComplete="off" />
      <TextField label="Minutes" type="number" inputMode="numeric" value={minutes} onChange={(event) => setMinutes(event.target.value)} />
      <div className="field">
        <label htmlFor="quick-add-track" className="field-label t-footnote">
          Track
        </label>
        <select id="quick-add-track" value={selectedTrack} onChange={(event) => setTrackId(event.target.value)} className="field-control">
          {tracks.map((track) => (
            <option key={track.id} value={track.id}>
              {track.name}
            </option>
          ))}
        </select>
      </div>
      <Button type="submit" disabled={saving} className="btn-block">
        Add
      </Button>
    </form>
  );
};

const BlocksCard = ({ day, tracks, burst, cosmos, onToggle, onCreated, onFailed }: {
  day: TodayResponse;
  burst: { taskId: string; seed: number } | null;
  cosmos: boolean;
  tracks: Track[];
  onToggle: (task: Task) => void;
  onCreated: (task: Task) => void;
  onFailed: () => void;
}) => (
  <GlassCard className="stack-lg" label="Today's blocks">
    <h2 className="t-headline">Today&apos;s blocks</h2>
    {day.tasks.length === 0 ? (
      <>
        <p role="status" className="t-subhead c-2">
          Nothing planned today
        </p>
        <QuickAdd date={day.date} tracks={tracks} onCreated={onCreated} onFailed={onFailed} />
      </>
    ) : (
      <ul className="rows">
        {day.tasks.map((task) => {
          const checked = task.status === "done";
          return (
            <li key={task.id} className="row-item">
              <button type="button" role="checkbox" aria-checked={checked} aria-label={task.title} onClick={() => onToggle(task)} className="row">
                <span aria-hidden="true" className="tick">
                  <motion.span className="tick-fill" initial={false} animate={{ scale: checked ? 1 : 0.6, opacity: checked ? 1 : 0 }} transition={pop} />
                  <motion.span className="tick-mark" initial={false} animate={{ scale: checked ? 1 : 0.3, opacity: checked ? 1 : 0 }} transition={pop}>
                    <Check strokeWidth={3} />
                  </motion.span>
                </span>
                <span aria-hidden="true" className="track-capsule" style={{ background: `var(--swatch-${tracks.find((track) => track.id === task.trackId)?.color ?? "azure"})` }} />
                <span className="row-text">
                  <span className={`t-callout row-title${checked ? " is-done" : ""}`}>{task.title}</span>
                  {task.detail && <span className="t-footnote c-3">{task.detail}</span>}
                  <ResourceLine title={task.title} />
                </span>
                <span className="t-subhead c-3 num">{task.minutes} min</span>
              </button>
              {burst?.taskId === task.id && <TickBurst seed={burst.seed} cosmos={cosmos} />}
            </li>
          );
        })}
      </ul>
    )}
  </GlassCard>
);

const RevisionCard = ({ cards, today }: { cards: Card[]; today: string }) => (
  <GlassCard className="stack-lg" label="Due for revision">
    <h2 className="t-headline">Due for revision</h2>
    {cards.length === 0 ? (
      <p className="t-subhead c-2">Nothing due today</p>
    ) : (
      <ul className="chips">
        {cards.map((card) => {
          const late = card.dueOn < today;
          return (
            <li key={card.id} className="chip">
              <span aria-hidden="true" className="chip-dot" style={{ background: `var(--${late ? "bad" : "warn"})` }} />
              <span>{card.topic}</span>
              <span className="c-3">{late ? `${diffDays(today, card.dueOn)} days overdue` : "Due today"}</span>
            </li>
          );
        })}
      </ul>
    )}
  </GlassCard>
);

export const TodayPage = ({ today }: { today: string }) => {
  const [day, setDay] = useState<TodayResponse | null>(null);
  const [tracks, setTracks] = useState<Track[]>([]);
  const [dueCards, setDueCards] = useState<Card[]>([]);
  const [error, setError] = useState("");
  const [toastTaskId, setToastTaskId] = useState<string | null>(null);
  const [activity, setActivity] = useState<ActivityDay[] | null>(null);
  const [burst, setBurst] = useState<{ taskId: string; seed: number } | null>(null);
  const [selected, setSelected] = useState(today);
  const [celebration, setCelebration] = useState<number | null>(null);
  const [announced, setAnnounced] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const motionAllowed = useMotionAllowed();
  const cosmos = useTheme().scene === "cosmos";

  useEffect(() => {
    if (!burst) return;
    const handle = setTimeout(() => setBurst(null), 900);
    return () => clearTimeout(handle);
  }, [burst]);

  useEffect(() => {
    if (celebration === null) return;
    const handle = setTimeout(() => setCelebration(null), 2800);
    return () => clearTimeout(handle);
  }, [celebration]);

  useEffect(() => {
    getToday().then(setDay, () => setError("Couldn't load today. Try again in a moment."));
    getActivity(addDays(today, -59), today).then(setActivity, () => undefined);
    listTracks().then(setTracks, () => undefined);
    getDue(today).then(
      (response) => setDueCards([...response.due].sort((a, b) => a.dueOn.localeCompare(b.dueOn)).slice(0, 3)),
      () => undefined,
    );
    return () => clearTimeout(timer.current);
  }, [today]);

  useEffect(() => {
    const refresh = () => void getToday().then(setDay, () => undefined);
    window.addEventListener(TASKS_CHANGED, refresh);
    return () => window.removeEventListener(TASKS_CHANGED, refresh);
  }, []);

  const setStatus = (id: string, status: Task["status"]) =>
    setDay((current) => {
      if (!current) return current;
      const tasks = current.tasks.map((task) => (task.id === id ? { ...task, status } : task));
      return { ...current, tasks, totals: totalsOf(tasks) };
    });

  const closeToast = () => {
    clearTimeout(timer.current);
    setToastTaskId(null);
  };

  const toggle = async (task: Task) => {
    const ticking = task.status !== "done";
    setError("");
    setStatus(task.id, ticking ? "done" : "open");
    if (ticking) {
      const seed = Date.now();
      if (motionAllowed()) setBurst({ taskId: task.id, seed });
      const after = day ? totalsOf(day.tasks.map((t) => (t.id === task.id ? { ...t, status: "done" as const } : t))) : null;
      if (day && after && after.totalCount > 0 && after.doneCount === after.totalCount) {
        setAnnounced(true);
        const key = `pgt-confetti:${day.date}`;
        if (sessionStorage.getItem(key) === null) {
          sessionStorage.setItem(key, "1");
          if (motionAllowed()) setCelebration(seed);
        }
      }
      setToastTaskId(task.id);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setToastTaskId(null), 5000);
    }
    try {
      await (ticking ? completeTask(task.id) : uncompleteTask(task.id));
    } catch {
      setStatus(task.id, task.status);
      closeToast();
      setError("Couldn't save that. Try again.");
    }
  };

  const undo = async () => {
    const id = toastTaskId;
    closeToast();
    if (!id) return;
    setStatus(id, "open");
    try {
      await uncompleteTask(id);
    } catch {
      setStatus(id, "done");
      setError("Couldn't undo that. Try again.");
    }
  };

  const created = (task: Task) => {
    setError("");
    setDay((current) => {
      if (!current) return current;
      const tasks = [...current.tasks, task];
      return { ...current, tasks, totals: totalsOf(tasks) };
    });
  };

  const streak = day
    ? currentStreak(
        [...(activity ?? []).filter((entry) => entry.date !== day.date).map((entry) => ({ date: entry.date, active: entry.doneCount > 0 })), { date: day.date, active: day.totals.doneCount > 0 }],
        day.date,
      )
    : 0;
  const allDone = announced && !!day && day.totals.totalCount > 0 && day.totals.doneCount === day.totals.totalCount;

  return (
    <>
      {error && (
        <p role="alert" className="field-error t-subhead">
          {error}
        </p>
      )}
      <WeekStrip today={today} selected={selected} onSelect={setSelected} />
      {selected === today && !day && !error && <SkeletonCard className="skeleton-today" />}
      {selected !== today && <OtherDay date={selected} onBack={() => setSelected(today)} />}
      {day && selected === today && (
        <>
          <NextUp task={day.tasks.find((task) => task.status !== "done")} onDone={(task) => void toggle(task)} />
          <HeroCard totals={day.totals} streak={activity ? streak : 0} animated={motionAllowed()} />
          <BlocksCard day={day} tracks={tracks} burst={burst} cosmos={cosmos} onToggle={(task) => void toggle(task)} onCreated={created} onFailed={() => setError("Couldn't add that task. Try again.")} />
        </>
      )}
      {selected === today && <RevisionCard cards={dueCards} today={today} />}
      <div aria-live="polite" className="all-done-region">
        {allDone && <p className="t-subhead c-2">All done for today</p>}
      </div>
      {celebration !== null && <Celebration seed={celebration} cosmos={cosmos} />}
      <UndoToast message={toastTaskId !== null ? "Marked done" : null} onUndo={() => void undo()} />
    </>
  );
};
