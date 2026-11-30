import { useEffect, useRef, useState, type FormEvent } from "react";
import { TaskCreate, type ActivityDay, type Card, type Task, type TodayResponse, type Track } from "@pgt/contracts";
import { Check } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { AppearanceCard } from "./AppearanceCard";
import { Button } from "./Button";
import { CountUp } from "./CountUp";
import { GlassCard } from "./GlassCard";
import { TextField } from "./TextField";
import { Celebration, TickBurst } from "../delight/Celebrations";
import { StreakFlame } from "../delight/StreakFlame";
import { currentStreak } from "../delight/streak";
import { completeTask, createTask, getActivity, getDue, getToday, listTracks, uncompleteTask } from "../lib/api";
import { addDays, diffDays } from "../lib/dates";
import { useMotionAllowed } from "../lib/useMotionAllowed";
import { useTheme } from "../lib/useTheme";
import { pop, ring, settle } from "../lib/motion";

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
    <GlassCard className="hero span-2" label="Daily progress">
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
                <span className={`t-callout row-title${checked ? " is-done" : ""}`}>{task.title}</span>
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

const UndoToast = ({ visible, onUndo }: { visible: boolean; onUndo: () => void }) => {
  const reduced = useReducedMotion();
  return (
    <div aria-live="polite" className="toast-region">
      {visible && (
        <motion.div
          className="toast"
          initial={reduced ? { opacity: 0 } : { opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={settle}
        >
          <span className="t-subhead">Marked done</span>
          <Button onClick={onUndo}>Undo</Button>
        </motion.div>
      )}
    </div>
  );
};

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
        <p role="alert" className="field-error t-subhead span-2">
          {error}
        </p>
      )}
      {day && (
        <>
          <HeroCard totals={day.totals} streak={activity ? streak : 0} animated={motionAllowed()} />
          <BlocksCard day={day} tracks={tracks} burst={burst} cosmos={cosmos} onToggle={(task) => void toggle(task)} onCreated={created} onFailed={() => setError("Couldn't add that task. Try again.")} />
        </>
      )}
      <RevisionCard cards={dueCards} today={today} />
      <AppearanceCard />
      <div aria-live="polite" className="all-done-region">
        {allDone && <p className="t-subhead c-2">All done for today</p>}
      </div>
      {celebration !== null && <Celebration seed={celebration} cosmos={cosmos} />}
      <UndoToast visible={toastTaskId !== null} onUndo={() => void undo()} />
    </>
  );
};
