import { SkeletonCard } from "./SkeletonCard";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  type ChangeEvent,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import type { PlanResponse, Task, Track } from "@pgt/contracts";
import { Check, Plus } from "lucide-react";
import { Button } from "./Button";
import { TextField } from "./TextField";
import {
  ApiError,
  addPhase,
  addWeek,
  createTask,
  deletePhase,
  deletePlan,
  deleteTask,
  deleteWeek,
  getPlan,
  getTasks,
  listTracks,
  notifyTasksChanged,
  seedPlan,
  updatePhase,
  updatePlan,
  updateTask,
  updateWeek,
} from "../lib/api";
import { WEEKDAYS, addDays, dayLabel, diffDays } from "../lib/dates";
import "./roadmap-editor.css";

type Week = PlanResponse["weeks"][number];
type Phase = PlanResponse["phases"][number];
type Confirming = "plan" | number | `phase-${number}` | null;
type Notice = { scope: string; kind: "saved" | "error" } | null;

type Editor = {
  notice: Notice;
  confirming: Confirming;
  setConfirming: (value: Confirming) => void;
  run: (scope: string, action: () => Promise<void>) => Promise<void>;
  show: (scope: string, kind: "saved" | "error") => void;
};

const GENERIC_FAILURE = "Something went wrong. Try again.";
const SAVED_MS = 4000;
const DEFAULT_WEEKS = "12";
const DEFAULT_TASK_MINUTES = "30";
const WEEK_DAYS = 7;

const EditorContext = createContext<Editor | null>(null);

const useEditor = () => {
  const editor = useContext(EditorContext);
  if (!editor) throw new Error("RoadmapEditor context missing");
  return editor;
};

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;

const byDay = (a: Task, b: Task) => a.plannedDate.localeCompare(b.plannedDate) || a.position - b.position;

const todayLocal = () => new Date().toLocaleDateString("en-CA");

const useDraft = <T extends Record<string, string>>(initial: T) => {
  const [draft, setDraft] = useState(initial);
  const changed = (key: keyof T) => draft[key] !== initial[key];
  const anyChanged = (Object.keys(initial) as (keyof T)[]).some(changed);
  const bind = (key: keyof T) => ({
    value: draft[key],
    onChange: (event: ChangeEvent<HTMLInputElement>) => setDraft((current) => ({ ...current, [key]: event.target.value })),
  });
  return { draft, changed, anyChanged, bind, setDraft };
};

const Notice = ({ scope }: { scope: string }) => {
  const { notice } = useEditor();
  if (notice?.scope !== scope) return null;
  return notice.kind === "saved" ? (
    <p role="status" className="editor-note editor-note-ok t-footnote">
      <Check aria-hidden="true" />
      Saved
    </p>
  ) : (
    <p role="alert" className="editor-note editor-note-bad t-footnote">
      {GENERIC_FAILURE}
    </p>
  );
};

const Confirm = ({
  label,
  scope,
  yes,
  onYes,
  onCancel,
  children,
}: {
  label: string;
  scope: string;
  yes: string;
  onYes: () => void;
  onCancel: () => void;
  children: ReactNode;
}) => {
  const messageId = useId();
  return (
    <div role="alertdialog" aria-label={label} aria-describedby={messageId} className="editor-confirm">
      <p id={messageId} className="t-subhead">
        {children}
      </p>
      <span className="editor-actions">
        <Button className="btn-quiet btn-danger" onClick={onYes}>
          {yes}
        </Button>
        <Button className="btn-quiet" autoFocus onClick={onCancel}>
          Cancel
        </Button>
      </span>
      <Notice scope={scope} />
    </div>
  );
};

const Card = ({ label, children }: { label: string; children: ReactNode }) => (
  <section aria-label={label} className="card editor-card">
    {children}
  </section>
);

const PlanDetails = ({ plan, onPlan }: { plan: PlanResponse["plan"]; onPlan: (next: PlanResponse) => void }) => {
  const { run } = useEditor();
  const form = useDraft({ name: plan.name, startDate: plan.startDate, dailyCapacityMin: String(plan.dailyCapacityMin) });
  const { draft, changed } = form;
  const save = () => {
    if (!form.anyChanged) return;
    void run("plan", async () =>
      onPlan(
        await updatePlan({
          ...(changed("name") && { name: draft.name }),
          ...(changed("startDate") && { startDate: draft.startDate }),
          ...(changed("dailyCapacityMin") && { dailyCapacityMin: Number(draft.dailyCapacityMin) }),
        }),
      ),
    );
  };
  return (
    <Card label="Plan details">
      <h3 className="t-headline">Plan details</h3>
      <div className="editor-fields">
        <TextField label="Name" {...form.bind("name")} />
        <TextField label="Start date" type="date" {...form.bind("startDate")} />
        <TextField label="Minutes per day" type="number" inputMode="numeric" min={5} max={600} {...form.bind("dailyCapacityMin")} />
      </div>
      <div className="editor-actions">
        <Button className="btn-sm" onClick={save}>
          Save
        </Button>
        <Notice scope="plan" />
      </div>
    </Card>
  );
};

const PhaseCard = ({ phase, weekCount, onPlan }: { phase: Phase; weekCount: number; onPlan: (next: PlanResponse) => void }) => {
  const { run, confirming, setConfirming } = useEditor();
  const deleteButton = useRef<HTMLButtonElement>(null);
  const confirmKey = `phase-${phase.number}` as const;
  const form = useDraft({ name: phase.name, targets: phase.targets, checkpoint: phase.checkpoint });
  const { draft, changed } = form;
  const scope = `phase-${phase.number}`;
  const remove = () =>
    void run(`delete-${scope}`, async () => {
      onPlan(await deletePhase(phase.number));
      setConfirming(null);
    });
  const cancel = () => {
    setConfirming(null);
    deleteButton.current?.focus();
  };
  const save = () => {
    if (!form.anyChanged) return;
    void run(scope, async () =>
      onPlan(
        await updatePhase(phase.number, {
          ...(changed("name") && { name: draft.name }),
          ...(changed("targets") && { targets: draft.targets }),
          ...(changed("checkpoint") && { checkpoint: draft.checkpoint }),
        }),
      ),
    );
  };
  return (
    <Card label={`Phase ${phase.number}`}>
      <h3 className="t-headline">Phase {phase.number}</h3>
      <p className="t-footnote editor-hint">
        {dayLabel(phase.startDate)} to {dayLabel(phase.endDate)}
      </p>
      <div className="editor-fields">
        <TextField label="Name" {...form.bind("name")} />
        <TextField label="Targets" {...form.bind("targets")} />
        <TextField label="Checkpoint" {...form.bind("checkpoint")} />
      </div>
      <div className="editor-actions">
        <Button className="btn-sm" onClick={save}>
          Save
        </Button>
        <Button
          ref={deleteButton}
          className="btn-sm btn-quiet btn-danger"
          onClick={() => setConfirming(confirmKey)}
        >
          Delete phase {phase.number}
        </Button>
        <Notice scope={scope} />
      </div>
      {confirming === confirmKey && (
        <Confirm label={`Delete phase ${phase.number}`} scope={`delete-${scope}`} yes="Delete" onYes={remove} onCancel={cancel}>
          {weekCount > 0 ? `Delete phase ${phase.number} and its ${plural(weekCount, "week")} with their tasks? This can’t be undone.` : `Delete phase ${phase.number}? This can’t be undone.`}
        </Confirm>
      )}
    </Card>
  );
};

const AddPhase = ({ onPlan }: { onPlan: (next: PlanResponse) => void }) => {
  const { run } = useEditor();
  const form = useDraft({ name: "", targets: "", checkpoint: "" });
  const { draft } = form;
  const add = () => {
    if (!draft.name.trim()) return;
    void run("new-phase", async () => {
      onPlan(
        await addPhase({
          name: draft.name,
          ...(draft.targets && { targets: draft.targets }),
          ...(draft.checkpoint && { checkpoint: draft.checkpoint }),
        }),
      );
      form.setDraft({ name: "", targets: "", checkpoint: "" });
    });
  };
  return (
    <Card label="Add phase">
      <h3 className="t-headline">Add phase</h3>
      <div className="editor-fields">
        <TextField label="New phase name" {...form.bind("name")} />
        <TextField label="New phase targets" {...form.bind("targets")} />
        <TextField label="New phase checkpoint" {...form.bind("checkpoint")} />
      </div>
      <div className="editor-actions">
        <Button className="btn-sm" onClick={add}>
          Add phase
        </Button>
        <Notice scope="new-phase" />
      </div>
    </Card>
  );
};

const TaskRow = ({ task, onChanged, onRemoved }: { task: Task; onChanged: (task: Task) => void; onRemoved: (id: string) => void }) => {
  const { run } = useEditor();
  const form = useDraft({ title: task.title, minutes: String(task.minutes), plannedDate: task.plannedDate });
  const { draft, changed } = form;
  const scope = `task-${task.id}`;
  const save = () => {
    if (!form.anyChanged) return;
    void run(scope, async () =>
      onChanged(
        await updateTask(task.id, {
          ...(changed("title") && { title: draft.title }),
          ...(changed("minutes") && { minutes: Number(draft.minutes) }),
          ...(changed("plannedDate") && { plannedDate: draft.plannedDate }),
        }),
      ),
    );
  };
  const remove = () =>
    void run(scope, async () => {
      await deleteTask(task.id);
      onRemoved(task.id);
    });
  return (
    <li className="task-edit">
      <div className="task-edit-row">
        <TextField label="Title" {...form.bind("title")} />
        <TextField label="Minutes" type="number" inputMode="numeric" min={5} max={600} {...form.bind("minutes")} />
        <TextField label="Day" type="date" {...form.bind("plannedDate")} />
      </div>
      <div className="editor-actions">
        <Button className="btn-sm" onClick={save}>
          Save
        </Button>
        <Button className="btn-sm btn-quiet btn-danger" onClick={remove}>
          Delete
        </Button>
        <Notice scope={scope} />
      </div>
    </li>
  );
};

const DayAdd = ({ date, track, onAdded }: { date: string; track: Track | undefined; onAdded: (task: Task) => void }) => {
  const { run } = useEditor();
  const form = useDraft({ title: "", minutes: DEFAULT_TASK_MINUTES });
  const { draft, setDraft } = form;
  const label = dayLabel(date);
  const add = () => {
    if (!track || !draft.title.trim()) return;
    void run(`add-task-${date}`, async () => {
      const created = await createTask({ trackId: track.id, title: draft.title, minutes: Number(draft.minutes), plannedDate: date });
      notifyTasksChanged();
      setDraft((current) => ({ ...current, title: "" }));
      onAdded(created);
    });
  };
  return (
    <div className="day-add">
      <input
        className="field-control day-add-title"
        aria-label={`New task title for ${label}`}
        placeholder="New task"
        {...form.bind("title")}
      />
      <input
        className="field-control day-add-minutes"
        type="number"
        inputMode="numeric"
        min={5}
        max={600}
        aria-label={`New task minutes for ${label}`}
        {...form.bind("minutes")}
      />
      <Button className="btn-sm btn-icon-only" disabled={!track} aria-label={`Add task to ${label}`} onClick={add}>
        <Plus aria-hidden="true" />
      </Button>
      <Notice scope={`add-task-${date}`} />
    </div>
  );
};

const WeekTasks = ({
  week,
  track,
  dayIndex,
  onDay,
  onCountChanged,
}: {
  week: Week;
  track: Track | undefined;
  dayIndex: number;
  onDay: (index: number) => void;
  onCountChanged: () => void;
}) => {
  const { show } = useEditor();
  const tabsId = useId();
  const [tasks, setTasks] = useState<Task[] | null>(null);
  const scope = `week-${week.weekNo}`;
  const dates = Array.from({ length: WEEK_DAYS }, (_, d) => addDays(week.startDate, d));
  const inWeek = (date: string) => diffDays(date, week.startDate) >= 0 && diffDays(date, week.startDate) < WEEK_DAYS;

  useEffect(() => {
    let live = true;
    getTasks(week.startDate, addDays(week.startDate, WEEK_DAYS - 1)).then(
      (range) => live && setTasks(range.days.flatMap((day) => day.tasks).sort(byDay)),
      () => live && show(scope, "error"),
    );
    return () => {
      live = false;
    };
  }, [week.id, week.startDate, scope, show]);

  const replace = (task: Task) => {
    setTasks((list) => (list ?? []).map((item) => (item.id === task.id ? task : item)).filter((item) => inWeek(item.plannedDate)).sort(byDay));
    onCountChanged();
  };
  const remove = (id: string) => {
    setTasks((list) => (list ?? []).filter((item) => item.id !== id));
    onCountChanged();
  };
  const append = (task: Task) => {
    if (inWeek(task.plannedDate)) setTasks((list) => [...(list ?? []), task].sort(byDay));
    onCountChanged();
  };

  const onTabKey = (event: KeyboardEvent<HTMLDivElement>) => {
    const next = {
      ArrowRight: (dayIndex + 1) % WEEK_DAYS,
      ArrowLeft: (dayIndex + WEEK_DAYS - 1) % WEEK_DAYS,
      Home: 0,
      End: WEEK_DAYS - 1,
    }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    onDay(next);
    document.getElementById(`${tabsId}-${next}`)?.focus();
  };

  if (!tasks) return <Notice scope={scope} />;
  const date = dates[dayIndex]!;
  return (
    <div role="group" aria-label={`Week ${week.weekNo} tasks`} className="week-tasks">
      {!track && <p className="t-footnote editor-hint">Create a track first to add tasks.</p>}
      <div role="tablist" aria-label="Days" className="editor-day-tabs" onKeyDown={onTabKey}>
        {dates.map((tabDate, index) => (
          <button
            key={tabDate}
            id={`${tabsId}-${index}`}
            type="button"
            role="tab"
            aria-selected={index === dayIndex}
            aria-controls={`${tabsId}-panel`}
            aria-label={`${WEEKDAYS[index]}, ${dayLabel(tabDate).split(" ").slice(1).join(" ")}`}
            tabIndex={index === dayIndex ? 0 : -1}
            className="editor-day-tab t-subhead"
            onClick={() => onDay(index)}
          >
            {WEEKDAYS[index]!.slice(0, 3)}
          </button>
        ))}
      </div>
      <section id={`${tabsId}-panel`} role="tabpanel" aria-label={dayLabel(date)} className="day-edit">
        <h4 className="t-subhead day-edit-name">{dayLabel(date)}</h4>
        <ul className="task-list">
          {tasks
            .filter((task) => task.plannedDate === date)
            .map((task) => (
              <TaskRow key={task.id} task={task} onChanged={replace} onRemoved={remove} />
            ))}
        </ul>
        <DayAdd key={date} date={date} track={track} onAdded={append} />
      </section>
    </div>
  );
};

const WeekPanel = ({
  week,
  track,
  dayIndex,
  onDay,
  onPlan,
  onCountChanged,
}: {
  week: Week;
  track: Track | undefined;
  dayIndex: number;
  onDay: (index: number) => void;
  onPlan: (next: PlanResponse) => void;
  onCountChanged: () => void;
}) => {
  const { run, confirming, setConfirming } = useEditor();
  const deleteButton = useRef<HTMLButtonElement>(null);
  const form = useDraft({ topics: week.topics });
  const scope = `week-${week.weekNo}`;
  const save = () => {
    if (!form.anyChanged) return;
    void run(scope, async () => onPlan(await updateWeek(week.weekNo, { topics: form.draft.topics })));
  };
  const remove = () =>
    void run(`delete-${scope}`, async () => {
      onPlan(await deleteWeek(week.weekNo));
      setConfirming(null);
    });
  const cancel = () => {
    setConfirming(null);
    deleteButton.current?.focus();
  };
  return (
    <div className="week-edit">
      <p className="t-footnote editor-hint">
        {dayLabel(week.startDate)} · {plural(week.totalTasks, "task")}
      </p>
      <TextField label={`Week ${week.weekNo} topics`} {...form.bind("topics")} />
      <div className="editor-actions">
        <Button className="btn-sm" aria-label={`Save week ${week.weekNo} topics`} onClick={save}>
          Save
        </Button>
        <Button ref={deleteButton} className="btn-sm btn-quiet btn-danger" onClick={() => setConfirming(week.weekNo)}>
          Delete week {week.weekNo}
        </Button>
        <Notice scope={scope} />
      </div>
      {confirming === week.weekNo && (
        <Confirm
          label={`Delete week ${week.weekNo}`}
          scope={`delete-${scope}`}
          yes={`Yes, delete week ${week.weekNo}`}
          onYes={remove}
          onCancel={cancel}
        >
          This deletes week {week.weekNo} and its {plural(week.totalTasks, "task")}. Later weeks move up by one.
        </Confirm>
      )}
      <WeekTasks week={week} track={track} dayIndex={dayIndex} onDay={onDay} onCountChanged={onCountChanged} />
    </div>
  );
};

const WeekPager = ({ index, count, onGo }: { index: number; count: number; onGo: (index: number) => void }) => (
  <nav aria-label="Week pages" className="week-pager">
    <Button className="btn-sm btn-quiet" disabled={index === 0} onClick={() => onGo(0)}>
      First
    </Button>
    <Button className="btn-sm btn-quiet" disabled={index === 0} onClick={() => onGo(index - 1)}>
      Previous
    </Button>
    <p aria-live="polite" className="t-subhead week-pager-status">
      Week {index + 1} of {count}
    </p>
    <Button className="btn-sm btn-quiet" disabled={index >= count - 1} onClick={() => onGo(index + 1)}>
      Next
    </Button>
    <Button className="btn-sm btn-quiet" disabled={index >= count - 1} onClick={() => onGo(count - 1)}>
      Last
    </Button>
  </nav>
);

const WeeksCard = ({
  today,
  weeks,
  track,
  onPlan,
  onCountChanged,
}: {
  today: string;
  weeks: Week[];
  track: Track | undefined;
  onPlan: (next: PlanResponse) => void;
  onCountChanged: () => void;
}) => {
  const [selected, setSelected] = useState(0);
  const [pickedDay, setPickedDay] = useState<number | null>(null);
  const index = Math.min(selected, weeks.length - 1);
  const week = weeks[index];
  const offset = week ? diffDays(today, week.startDate) : -1;
  const dayIndex = pickedDay ?? (offset >= 0 && offset < WEEK_DAYS ? offset : 0);
  const goTo = (target: number) => {
    setPickedDay(dayIndex);
    setSelected(target);
  };
  return (
    <Card label="Weeks">
      <h3 className="t-headline">Weeks</h3>
      {week && (
        <>
          <WeekPager index={index} count={weeks.length} onGo={goTo} />
          <WeekPanel
            key={week.id}
            week={week}
            track={track}
            dayIndex={dayIndex}
            onDay={setPickedDay}
            onPlan={onPlan}
            onCountChanged={onCountChanged}
          />
        </>
      )}
      <AddWeek onPlan={onPlan} />
    </Card>
  );
};

const AddWeek = ({ onPlan }: { onPlan: (next: PlanResponse) => void }) => {
  const { run } = useEditor();
  const form = useDraft({ topics: "" });
  const add = () =>
    void run("new-week", async () => {
      onPlan(await addWeek({ topics: form.draft.topics }));
      form.setDraft({ topics: "" });
    });
  return (
    <div className="week-add">
      <TextField label="New week topics" {...form.bind("topics")} />
      <div className="editor-actions">
        <Button className="btn-sm" onClick={add}>
          Add week
        </Button>
        <Notice scope="new-week" />
      </div>
    </div>
  );
};

const StartOver = ({ plan, onGone }: { plan: PlanResponse; onGone: () => void }) => {
  const { run, confirming, setConfirming } = useEditor();
  const trigger = useRef<HTMLButtonElement>(null);
  const yes = () =>
    void run("start-over", async () => {
      await deletePlan();
      setConfirming(null);
      onGone();
    });
  const cancel = () => {
    setConfirming(null);
    trigger.current?.focus();
  };
  return (
    <Card label="Start over">
      <h3 className="t-headline">Start over</h3>
      <p className="t-subhead editor-hint">Delete this roadmap and pick a fresh starting point.</p>
      <div className="editor-actions">
        <Button ref={trigger} className="btn-sm btn-quiet btn-danger" onClick={() => setConfirming("plan")}>
          Start over
        </Button>
      </div>
      {confirming === "plan" && (
        <Confirm label="Start over" scope="start-over" yes="Yes, start over" onYes={yes} onCancel={cancel}>
          This deletes “{plan.plan.name}”, its {plural(plan.weeks.length, "week")} and {plural(plan.progress.totalTasks, "task")}. This can’t be undone.
        </Confirm>
      )}
    </Card>
  );
};

const HOW_WITH_PLAN = [
  "This roadmap is yours. The starter plan was only a template, so change anything.",
  "Edit a detail, then press Save next to it. Nothing changes until you do.",
  "Moving the start date shifts every week and task by the same number of days.",
];

const HOW_NO_PLAN = [
  "Pick the starter roadmap, or start blank with empty weeks.",
  "Then rename phases, write week topics, and add or remove tasks.",
  "You can start over any time from this page.",
];

const HowItWorks = ({ steps }: { steps: string[] }) => (
  <ul aria-label="How this works" className="editor-how t-subhead">
    {steps.map((step) => (
      <li key={step}>{step}</li>
    ))}
  </ul>
);

const Choose = ({ onPlan }: { onPlan: (next: PlanResponse) => void }) => {
  const { run } = useEditor();
  const [startDate, setStartDate] = useState(todayLocal);
  const [weeks, setWeeks] = useState(DEFAULT_WEEKS);
  const start = (template: "default" | "blank") =>
    void run("seed", async () =>
      onPlan(
        await seedPlan({
          template,
          ...(startDate && { startDate }),
          ...(template === "blank" && { weeks: Number(weeks) }),
        }),
      ),
    );
  return (
    <>
      <Card label="Start your roadmap">
        <div className="editor-fields">
          <TextField label="Start date" type="date" value={startDate} onChange={(event) => setStartDate(event.target.value)} />
          <TextField
            label="Number of weeks"
            type="number"
            inputMode="numeric"
            min={1}
            max={104}
            value={weeks}
            onChange={(event) => setWeeks(event.target.value)}
          />
        </div>
        <p className="t-footnote editor-hint">The number of weeks is used when you start blank.</p>
        <Notice scope="seed" />
      </Card>
      <div className="editor-choices">
        <section className="card editor-card" aria-label="Starter roadmap">
          <h3 className="t-headline">Starter roadmap</h3>
          <p className="t-subhead editor-hint">A ready-made plan for a job switch. You can edit every part of it.</p>
          <Button className="btn-block" onClick={() => start("default")}>
            Use the starter roadmap
          </Button>
        </section>
        <section className="card editor-card" aria-label="Blank roadmap">
          <h3 className="t-headline">Blank roadmap</h3>
          <p className="t-subhead editor-hint">Empty weeks that you fill in yourself.</p>
          <Button className="btn-block btn-quiet" onClick={() => start("blank")}>
            Start blank
          </Button>
        </section>
      </div>
    </>
  );
};

export const RoadmapEditor = ({ today }: { today: string }) => {
  const [plan, setPlan] = useState<PlanResponse | null | undefined>(undefined);
  const [failed, setFailed] = useState(false);
  const [tracks, setTracks] = useState<Track[]>([]);
  const [notice, setNotice] = useState<Notice>(null);
  const [confirming, setConfirming] = useState<Confirming>(null);
  const timer = useRef<number | undefined>(undefined);
  const busy = useRef(false);

  const show = useCallback((scope: string, kind: "saved" | "error") => {
    window.clearTimeout(timer.current);
    setNotice({ scope, kind });
    if (kind === "saved") timer.current = window.setTimeout(() => setNotice(null), SAVED_MS);
  }, []);

  const run = useCallback(
    async (scope: string, action: () => Promise<void>) => {
      if (busy.current) return;
      busy.current = true;
      setNotice(null);
      try {
        await action();
        show(scope, "saved");
      } catch {
        show(scope, "error");
      } finally {
        busy.current = false;
      }
    },
    [show],
  );

  const load = useCallback(() => {
    setFailed(false);
    getPlan().then(setPlan, (error: unknown) => {
      if (error instanceof ApiError && error.status === 404) setPlan(null);
      else setFailed(true);
    });
    listTracks().then(setTracks, () => undefined);
  }, []);

  useEffect(() => {
    load();
    return () => window.clearTimeout(timer.current);
  }, [load]);

  const refreshCounts = () => void getPlan().then(setPlan, () => undefined);

  const editor: Editor = { notice, confirming, setConfirming, run, show };
  const firstTrack = tracks[0];

  return (
    <EditorContext.Provider value={editor}>
      <section aria-label="Customize roadmap" aria-busy={plan === undefined && !failed ? true : undefined} className="roadmap-editor">
        <header className="editor-head">
          <h2 className="t-title2">Customize roadmap</h2>
        </header>
        {failed ? (
          <Card label="Roadmap unavailable">
            <p role="alert" className="editor-note editor-note-bad t-footnote">
              {GENERIC_FAILURE}
            </p>
            <div className="editor-actions">
              <Button className="btn-sm" onClick={load}>
                Try again
              </Button>
            </div>
          </Card>
        ) : plan === undefined ? (
          <>
            <SkeletonCard lines={3} />
            <SkeletonCard lines={5} />
          </>
        ) : (
          <>
            <HowItWorks steps={plan ? HOW_WITH_PLAN : HOW_NO_PLAN} />
            {plan === null ? (
              <Choose onPlan={setPlan} />
            ) : (
              <>
                <PlanDetails plan={plan.plan} onPlan={setPlan} />
                {plan.phases.map((phase) => (
                  <PhaseCard
                    key={phase.id}
                    phase={phase}
                    weekCount={plan.weeks.filter((week) => week.phaseNumber === phase.number).length}
                    onPlan={setPlan}
                  />
                ))}
                <AddPhase onPlan={setPlan} />
                <WeeksCard today={today} weeks={plan.weeks} track={firstTrack} onPlan={setPlan} onCountChanged={refreshCounts} />
                <StartOver plan={plan} onGone={() => setPlan(null)} />
              </>
            )}
          </>
        )}
      </section>
    </EditorContext.Provider>
  );
};
