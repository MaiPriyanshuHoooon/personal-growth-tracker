import { z } from "zod";

export const HealthResponse = z.object({ status: z.literal("ok") });
export type HealthResponse = z.infer<typeof HealthResponse>;

export const ApiEnv = z.object({
  API_PORT: z.coerce.number().int().min(1).max(65535).default(8787),
  HOST: z.string().min(1).default("127.0.0.1"),
  BETTER_AUTH_SECRET: z.string().min(32).optional(),
  BETTER_AUTH_URL: z.url().optional(),
  AGENTS_URL: z
    .url()
    .refine((value) => {
      const { protocol, hostname } = new URL(value);
      return protocol === "https:" || (protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(hostname));
    })
    .optional(),
  INTERNAL_TOKEN: z.string().min(32).optional(),
  ALLOWED_EMAILS: z.string().optional(),
});
export type ApiEnv = z.infer<typeof ApiEnv>;

export const TRACK_TEMPLATES = ["course", "skill", "habit", "project", "reading", "blank"] as const;
export const TRACK_COLORS = ["azure", "spruce", "ember", "violet", "crimson"] as const;

const TrackName = z.string().trim().min(1).max(80);

export const Track = z.object({
  id: z.uuid(),
  name: TrackName,
  template: z.enum(TRACK_TEMPLATES),
  color: z.enum(TRACK_COLORS),
  parentId: z.uuid().nullable(),
  createdAt: z.coerce.date(),
  updatedAt: z.coerce.date(),
});
export type Track = z.infer<typeof Track>;

export const TrackCreate = z.object({
  name: TrackName,
  template: z.enum(TRACK_TEMPLATES),
  color: z.enum(TRACK_COLORS),
  parentId: z.uuid().optional(),
});
export type TrackCreate = z.infer<typeof TrackCreate>;

export const TrackUpdate = z
  .object({ name: TrackName, color: z.enum(TRACK_COLORS), parentId: z.uuid().nullable() })
  .partial();
export type TrackUpdate = z.infer<typeof TrackUpdate>;

export const METRIC_TYPES = ["number", "duration", "count", "boolean", "text", "rating"] as const;

export const MetricDefinition = z.object({
  id: z.uuid(),
  trackId: z.uuid(),
  key: z.string(),
  label: z.string(),
  type: z.enum(METRIC_TYPES),
  unit: z.string().nullable(),
});
export type MetricDefinition = z.infer<typeof MetricDefinition>;

export const MetricCreate = z.object({
  label: z.string().trim().min(1).max(40),
  type: z.enum(METRIC_TYPES),
  unit: z.string().max(16).optional(),
});
export type MetricCreate = z.infer<typeof MetricCreate>;

export const TASK_STATUSES = ["open", "done", "skipped"] as const;

export const IsoDate = z.iso.date();
export const LocalTime = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);

export const Task = z.object({
  id: z.uuid(),
  trackId: z.uuid(),
  plannedDate: IsoDate,
  startLocal: LocalTime.nullable(),
  minutes: z.number().int(),
  title: z.string(),
  detail: z.string().nullable().default(null),
  position: z.number().int(),
  status: z.enum(TASK_STATUSES),
  completedAt: z.coerce.date().nullable(),
  originalDate: IsoDate.nullable(),
  createdAt: z.coerce.date(),
  updatedAt: z.coerce.date(),
});
export type Task = z.infer<typeof Task>;

export const TaskCreate = z.object({
  trackId: z.uuid(),
  plannedDate: IsoDate,
  startLocal: LocalTime.optional(),
  minutes: z.number().int().min(1).max(600),
  title: z.string().trim().min(1).max(120),
});
export type TaskCreate = z.infer<typeof TaskCreate>;

export const TodayResponse = z.object({
  date: IsoDate,
  tasks: z.array(Task),
  totals: z.object({
    plannedMinutes: z.number().int().min(0),
    doneMinutes: z.number().int().min(0),
    doneCount: z.number().int().min(0),
    totalCount: z.number().int().min(0),
  }),
});
export type TodayResponse = z.infer<typeof TodayResponse>;

const MAX_TASKS_RANGE_DAYS = 42;

export const TasksRange = z
  .object({ from: IsoDate, to: IsoDate })
  .refine(({ from, to }) => from <= to, { message: "from must not be after to" })
  .refine(({ from, to }) => (Date.parse(to) - Date.parse(from)) / 86_400_000 + 1 <= MAX_TASKS_RANGE_DAYS, {
    message: "range must be at most 42 days",
  });
export type TasksRange = z.infer<typeof TasksRange>;

export const TasksRangeResponse = z.object({ days: z.array(z.object({ date: IsoDate, tasks: z.array(Task) })) });
export type TasksRangeResponse = z.infer<typeof TasksRangeResponse>;

export type Resource = { name: string; url: string | null };

export const RESOURCES = {
  aiCourse: { name: "Padho with Pratyush · AI Engineer", url: null },
  googleSkills: { name: "Google Skills · Develop Agents with ADK", url: null },
  dsa: { name: "Padho with Pratyush · DSA Patterns 2025", url: null },
  backend: { name: "roadmap.sh · Backend", url: "https://roadmap.sh/backend" },
  systemDesign: { name: "System Design Primer", url: "https://github.com/donnemartin/system-design-primer" },
} satisfies Record<string, Resource>;

const RESOURCE_BY_TITLE: Record<string, Resource> = {
  "AI course": RESOURCES.aiCourse,
  "Google Skills": RESOURCES.googleSkills,
  DSA: RESOURCES.dsa,
  Backend: RESOURCES.backend,
  "Backend project": RESOURCES.backend,
  "System design": RESOURCES.systemDesign,
  "Mocks and interview prep": RESOURCES.dsa,
};

const RESOURCES_BY_PHASE: Record<number, Resource[]> = {
  1: [RESOURCES.aiCourse, RESOURCES.googleSkills],
  2: [RESOURCES.dsa, RESOURCES.backend, RESOURCES.systemDesign],
  3: [RESOURCES.dsa, RESOURCES.systemDesign, RESOURCES.backend],
  4: [RESOURCES.dsa, RESOURCES.systemDesign],
};

export const resourceForTask = (title: string): Resource | null => RESOURCE_BY_TITLE[title] ?? null;
export const resourcesForPhase = (phase: number): Resource[] => RESOURCES_BY_PHASE[phase] ?? [];

export const RescheduleRequest = z.object({ date: IsoDate.optional() }).optional();
export type RescheduleRequest = z.infer<typeof RescheduleRequest>;

export const RescheduleResponse = z.object({ moved: z.number().int().min(0) });
export type RescheduleResponse = z.infer<typeof RescheduleResponse>;

const Count = z.number().int().min(0);

export const PlanResponse = z.object({
  plan: z.object({ id: z.uuid(), name: z.string(), startDate: IsoDate, endDate: IsoDate, dailyCapacityMin: z.number().int() }),
  phases: z.array(
    z.object({ id: z.uuid(), number: z.number().int(), name: z.string(), startDate: IsoDate, endDate: IsoDate, targets: z.string(), checkpoint: z.string() }),
  ),
  weeks: z.array(
    z.object({ id: z.uuid(), weekNo: z.number().int(), phaseNumber: z.number().int(), startDate: IsoDate, topics: z.string(), totalTasks: Count, doneTasks: Count }),
  ),
  checkpoints: z.array(z.object({ date: IsoDate, title: z.string() })),
  progress: z.object({ totalTasks: Count, doneTasks: Count }),
});
export type PlanResponse = z.infer<typeof PlanResponse>;

const hasField = (value: object) => Object.keys(value).length > 0;
const EDIT_TEXT_MAX = 500;
const PlanName = z.string().trim().min(1).max(80);

export const SeedRequest = z
  .object({ template: z.enum(["default", "blank"]).optional(), startDate: IsoDate.optional(), weeks: z.number().int().min(1).max(104).optional() })
  .optional();
export type SeedRequest = z.infer<typeof SeedRequest>;

export const PlanPatch = z
  .object({ name: PlanName.optional(), startDate: IsoDate.optional(), dailyCapacityMin: z.number().int().min(5).max(600).optional() })
  .refine(hasField);
export type PlanPatch = z.infer<typeof PlanPatch>;

export const PhasePatch = z
  .object({ name: PlanName.optional(), targets: z.string().max(EDIT_TEXT_MAX).optional(), checkpoint: z.string().max(EDIT_TEXT_MAX).optional() })
  .refine(hasField);
export type PhasePatch = z.infer<typeof PhasePatch>;

export const PhaseCreate = z.object({ name: PlanName, targets: z.string().max(EDIT_TEXT_MAX).optional(), checkpoint: z.string().max(EDIT_TEXT_MAX).optional() });
export type PhaseCreate = z.infer<typeof PhaseCreate>;

const WeekTopics = z.string().trim().min(1).max(EDIT_TEXT_MAX);

export const WeekCreate = z.object({ topics: WeekTopics, phaseNumber: z.number().int().min(1).optional() });
export type WeekCreate = z.infer<typeof WeekCreate>;

export const WeekPatch = z.object({ topics: WeekTopics });
export type WeekPatch = z.infer<typeof WeekPatch>;

export const TaskPatch = z.object({
  title: TaskCreate.shape.title.optional(),
  minutes: z.number().int().min(5).max(600).optional(),
  plannedDate: IsoDate.optional(),
  topic: z.string().max(EDIT_TEXT_MAX).optional(),
});
export type TaskPatch = z.infer<typeof TaskPatch>;

export const TaskMove = z.object({ plannedDate: IsoDate, position: z.number().int().min(0).optional() });
export type TaskMove = z.infer<typeof TaskMove>;

const MAX_ACTIVITY_DAYS = 400;
const DAY_MS = 86_400_000;

export const ActivityRange = z
  .object({ from: IsoDate, to: IsoDate })
  .refine(({ from, to }) => from <= to, { message: "from must not be after to" })
  .refine(({ from, to }) => (Date.parse(to) - Date.parse(from)) / DAY_MS + 1 <= MAX_ACTIVITY_DAYS, {
    message: "range must be at most 400 days",
  });
export type ActivityRange = z.infer<typeof ActivityRange>;

export const ActivityDay = z.object({ date: IsoDate, doneMinutes: Count, doneCount: Count, plannedMinutes: Count });
export type ActivityDay = z.infer<typeof ActivityDay>;

export const ActivityResponse = z.array(ActivityDay);
export type ActivityResponse = z.infer<typeof ActivityResponse>;

export const ActivityDayResponse = z.object({ day: ActivityDay, tasks: z.array(Task) });
export type ActivityDayResponse = z.infer<typeof ActivityDayResponse>;

export const CARD_POOLS = ["active", "monthly"] as const;
export const CARD_SOURCES = ["manual", "gap", "mock", "agent"] as const;
export const CARD_GRADES = ["pass", "miss"] as const;
export const GAP_STATUSES = ["open", "carded"] as const;

const CardTopic = z.string().trim().min(1).max(80);
const CardFront = z.string().min(1).max(500);
const CardBack = z.string().min(1).max(2000);

export const Card = z.object({
  id: z.uuid(),
  topic: CardTopic,
  front: CardFront,
  back: CardBack,
  step: z.number().int().min(0).max(4),
  dueOn: IsoDate,
  pool: z.enum(CARD_POOLS),
  source: z.enum(CARD_SOURCES),
  resolveFromBlank: z.boolean(),
  createdAt: z.coerce.date(),
});
export type Card = z.infer<typeof Card>;

export const CardCreate = z.object({
  topic: CardTopic,
  front: CardFront,
  back: CardBack,
  source: z.enum(CARD_SOURCES).default("manual"),
});
export type CardCreate = z.infer<typeof CardCreate>;

export const CardUpdate = z.object({ topic: CardTopic, front: CardFront, back: CardBack }).partial();
export type CardUpdate = z.infer<typeof CardUpdate>;

export const CardReview = z.object({ grade: z.enum(CARD_GRADES) });
export type CardReview = z.infer<typeof CardReview>;

export const DueResponse = z.object({
  date: IsoDate,
  due: z.array(Card),
  cumulative: z.array(Card),
  upcoming: z.array(z.object({ date: IsoDate, count: Count })),
});
export type DueResponse = z.infer<typeof DueResponse>;

export const GapItem = z.object({
  id: z.uuid(),
  topic: CardTopic,
  note: z.string().max(500),
  status: z.enum(GAP_STATUSES),
  cardId: z.uuid().nullable(),
  createdAt: z.coerce.date(),
});
export type GapItem = z.infer<typeof GapItem>;

export const GapCreate = z.object({ topic: CardTopic, note: z.string().max(500) });
export type GapCreate = z.infer<typeof GapCreate>;

export const GapToCard = z.object({ front: CardFront, back: CardBack });
export type GapToCard = z.infer<typeof GapToCard>;

export const ROUND_TYPES = ["concept", "dsa", "system_design", "ai", "behavioural", "full_loop"] as const;
export const RoundType = z.enum(ROUND_TYPES);
export type RoundType = z.infer<typeof RoundType>;

export const InterviewCreate = z.object({ roundType: RoundType, week: z.number().int().min(1).max(34) });
export type InterviewCreate = z.infer<typeof InterviewCreate>;

export const TurnRequest = z.object({ message: z.string().trim().min(1).max(4000) });
export type TurnRequest = z.infer<typeof TurnRequest>;

const Criterion = z.object({ score: z.number().int().min(1).max(5), evidence: z.string().min(1).max(500) });

const Flashcard = z.object({ front: z.string().min(1).max(500), back: z.string().min(1).max(1000) });

export const Scorecard = z.strictObject({
  criteria: z.strictObject({
    correctness: Criterion,
    problem_solving: Criterion,
    communication: Criterion,
    depth: Criterion,
    hint_handling: Criterion,
  }),
  signal: z.enum(["pass", "borderline", "fail"]),
  gaps: z.array(z.object({ topic: z.string().min(1).max(200), relearn: z.string().min(1).max(200) })).length(3),
  model_answers: z.array(z.object({ question: z.string().min(1).max(500), outline: z.string().min(1).max(2000) })).max(20).default([]),
  flashcards: z.array(Flashcard).min(3).max(5),
});
export type Scorecard = z.infer<typeof Scorecard>;

export const MockSession = z.object({
  id: z.uuid(),
  roundType: RoundType,
  week: z.number().int().min(1).max(34),
  status: z.enum(["active", "completed"]),
  scorecard: Scorecard.nullable(),
  createdAt: z.coerce.date(),
  completedAt: z.coerce.date().nullable(),
});
export type MockSession = z.infer<typeof MockSession>;

export const MockMessage = z.object({
  id: z.uuid(),
  sessionId: z.uuid(),
  role: z.enum(["user", "model"]),
  text: z.string(),
  createdAt: z.coerce.date(),
});
export type MockMessage = z.infer<typeof MockMessage>;

export const CardsProposalPayload = z.object({ cards: z.array(Flashcard).min(1).max(5) });
export const ScorecardProposalPayload = z.object({ scorecard: Scorecard });

export const EXERCISE_KINDS = ["rhythm", "lead", "chords", "technique"] as const;
export const REPERTOIRE_STATUSES = ["learning", "polishing", "performance_ready"] as const;
export const COACH_AGENTS = ["guitar_coach", "planner", "skill_architect", "revision_coach", "insights_analyst", "career_coach"] as const;

const Bpm = z.number().int().min(20).max(300);
const HttpsUrl = z.url({ protocol: /^https$/ });

export const CoachAgent = z.enum(COACH_AGENTS);
export type CoachAgent = z.infer<typeof CoachAgent>;

export const GuitarExercise = z.object({
  id: z.uuid(),
  name: z.string(),
  kind: z.enum(EXERCISE_KINDS),
  targetBpm: Bpm,
  createdAt: z.coerce.date(),
});
export type GuitarExercise = z.infer<typeof GuitarExercise>;

export const ExerciseCreate = z.object({
  name: z.string().trim().min(1).max(80),
  kind: z.enum(EXERCISE_KINDS),
  targetBpm: Bpm,
});
export type ExerciseCreate = z.infer<typeof ExerciseCreate>;

export const TempoLog = z.object({
  id: z.uuid(),
  exerciseId: z.uuid(),
  bpm: Bpm,
  clean: z.boolean(),
  loggedOn: IsoDate,
  createdAt: z.coerce.date(),
});
export type TempoLog = z.infer<typeof TempoLog>;

export const TempoLogCreate = z.object({ bpm: Bpm, clean: z.boolean() });
export type TempoLogCreate = z.infer<typeof TempoLogCreate>;

export const TempoDetail = z.object({
  exercise: GuitarExercise,
  logs: z.array(TempoLog),
  best: Bpm.nullable(),
  suggested: Bpm.nullable(),
});
export type TempoDetail = z.infer<typeof TempoDetail>;

const RepertoireTitle = z.string().trim().min(1).max(120);
const RepertoireArtist = z.string().max(80);
const RepertoireStatus = z.enum(REPERTOIRE_STATUSES);

export const RepertoireItem = z.object({
  id: z.uuid(),
  title: z.string(),
  artist: z.string(),
  status: RepertoireStatus,
  tabUrl: z.string().nullable(),
  createdAt: z.coerce.date(),
  updatedAt: z.coerce.date(),
});
export type RepertoireItem = z.infer<typeof RepertoireItem>;

export const RepertoireCreate = z.object({
  title: RepertoireTitle,
  artist: RepertoireArtist.default(""),
  status: RepertoireStatus.default("learning"),
  tabUrl: HttpsUrl.optional(),
});
export type RepertoireCreate = z.infer<typeof RepertoireCreate>;

export const RepertoireUpdate = z
  .object({ title: RepertoireTitle, artist: RepertoireArtist, status: RepertoireStatus, tabUrl: HttpsUrl.nullable() })
  .partial();
export type RepertoireUpdate = z.infer<typeof RepertoireUpdate>;

export const PracticeSession = z.object({
  id: z.uuid(),
  minutes: z.number().int().min(1).max(600),
  note: z.string(),
  loggedOn: IsoDate,
  createdAt: z.coerce.date(),
});
export type PracticeSession = z.infer<typeof PracticeSession>;

export const SessionCreate = z.object({
  minutes: z.number().int().min(1).max(600),
  note: z.string().max(500).default(""),
});
export type SessionCreate = z.infer<typeof SessionCreate>;

export const SessionRange = z
  .object({ from: IsoDate.optional(), to: IsoDate.optional() })
  .refine(({ from, to }) => from === undefined || to === undefined || from <= to, { message: "from must not be after to" });
export type SessionRange = z.infer<typeof SessionRange>;

export const GuitarPlanPayload = z.object({
  weeks: z
    .array(
      z.object({
        week: z.number().int().min(1).max(4),
        days: z
          .array(
            z.object({
              offset: z.number().int().min(0).max(27),
              title: z.string().trim().min(1).max(120),
              minutes: z.number().int().min(5).max(120),
            }),
          )
          .min(1)
          .max(28),
      }),
    )
    .min(1)
    .max(4),
});
export type GuitarPlanPayload = z.infer<typeof GuitarPlanPayload>;

export const APPLICATION_STAGES = ["wishlist", "applied", "screen", "interview", "offer", "rejected"] as const;

const ApplicationCompany = z.string().trim().min(1).max(80);
const ApplicationRole = z.string().trim().min(1).max(80);
const ApplicationReferral = z.string().max(120);
const ApplicationNotes = z.string().max(2000);
const ApplicationStage = z.enum(APPLICATION_STAGES);

export const Application = z.object({
  id: z.uuid(),
  company: ApplicationCompany,
  role: ApplicationRole,
  stage: ApplicationStage,
  referral: ApplicationReferral,
  notes: ApplicationNotes,
  appliedOn: IsoDate.nullable(),
  position: z.number().int().min(0),
  createdAt: z.coerce.date(),
  updatedAt: z.coerce.date(),
});
export type Application = z.infer<typeof Application>;

export const ApplicationCreate = z.object({
  company: ApplicationCompany,
  role: ApplicationRole,
  stage: ApplicationStage.default("wishlist"),
  referral: ApplicationReferral.default(""),
  notes: ApplicationNotes.default(""),
  appliedOn: IsoDate.optional(),
});
export type ApplicationCreate = z.infer<typeof ApplicationCreate>;
export type ApplicationCreateInput = z.input<typeof ApplicationCreate>;

export const ApplicationUpdate = z
  .object({
    company: ApplicationCompany,
    role: ApplicationRole,
    stage: ApplicationStage,
    referral: ApplicationReferral,
    notes: ApplicationNotes,
    appliedOn: IsoDate.nullable(),
    position: z.number().int().min(0),
  })
  .partial();
export type ApplicationUpdate = z.infer<typeof ApplicationUpdate>;

const UsageCount = z.number().int().min(0);

export const AiUsage = z.object({
  today: z.object({ requests: UsageCount, tokens: UsageCount, limits: z.object({ requests: UsageCount, tokens: UsageCount }) }),
  byDay: z.array(z.object({ date: IsoDate, requests: UsageCount, tokens: UsageCount })),
  byAgent: z.array(z.object({ agent: z.string(), requests: UsageCount, tokens: UsageCount })),
});
export type AiUsage = z.infer<typeof AiUsage>;

export const AiUsageQuery = z.object({ days: z.coerce.number().int().min(1).max(90).default(30) });

export const ReschedulePayload = z.object({
  moves: z.array(z.object({ taskId: z.uuid(), date: IsoDate })).min(1).max(50),
});
export const TrackProposalPayload = z.object({
  name: TrackName,
  template: z.enum(TRACK_TEMPLATES),
  metrics: z.array(MetricCreate.pick({ label: true, type: true })).max(8),
});
export const ApplicationProposalPayload = ApplicationCreate.pick({ company: true, role: true, stage: true });

const withoutBlanks = (value: unknown) =>
  value && typeof value === "object" && !Array.isArray(value)
    ? Object.fromEntries(Object.entries(value).filter(([, field]) => field !== null && field !== ""))
    : value;

const PhaseNumber = z.number().int().min(1).max(50);
const WeekNumber = z.number().int().min(1).max(200);
const EditText = z.string().max(EDIT_TEXT_MAX);

export const RoadmapOp = z.preprocess(
  withoutBlanks,
  z.discriminatedUnion("op", [
    z.object({ op: z.literal("rename_plan"), name: PlanName }),
    z.object({ op: z.literal("set_start_date"), startDate: IsoDate }),
    z
      .object({ op: z.literal("update_phase"), phase: PhaseNumber, name: PlanName.optional(), targets: EditText.optional(), checkpoint: EditText.optional() })
      .refine((op) => op.name !== undefined || op.targets !== undefined || op.checkpoint !== undefined),
    z.object({ op: z.literal("add_phase"), name: PlanName, targets: EditText.optional(), checkpoint: EditText.optional() }),
    z.object({ op: z.literal("delete_phase"), phase: PhaseNumber }),
    z.object({ op: z.literal("add_week"), topics: WeekTopics, phase: PhaseNumber.optional() }),
    z.object({ op: z.literal("update_week"), week: WeekNumber, topics: WeekTopics }),
    z.object({ op: z.literal("delete_week"), week: WeekNumber }),
  ]),
);
export type RoadmapOp = z.infer<typeof RoadmapOp>;

export const RoadmapProposalPayload = z.object({ summary: z.string().trim().min(1).max(300), ops: z.array(RoadmapOp).min(1).max(40) });
export type RoadmapProposalPayload = z.infer<typeof RoadmapProposalPayload>;

export const PROPOSAL_STATUSES = ["pending", "approved", "rejected"] as const;

const proposalBase = {
  id: z.uuid(),
  sourceSessionId: z.uuid().nullable(),
  status: z.enum(PROPOSAL_STATUSES),
  agent: z.enum(["interviewer", "chat", ...COACH_AGENTS]).default("interviewer"),
  createdAt: z.coerce.date(),
  decidedAt: z.coerce.date().nullable(),
};

export const Proposal = z.discriminatedUnion("kind", [
  z.object({ ...proposalBase, kind: z.literal("cards"), payload: CardsProposalPayload }),
  z.object({ ...proposalBase, kind: z.literal("scorecard"), payload: ScorecardProposalPayload }),
  z.object({ ...proposalBase, kind: z.literal("plan"), payload: GuitarPlanPayload }),
  z.object({ ...proposalBase, kind: z.literal("reschedule"), payload: ReschedulePayload }),
  z.object({ ...proposalBase, kind: z.literal("track"), payload: TrackProposalPayload }),
  z.object({ ...proposalBase, kind: z.literal("application"), payload: ApplicationProposalPayload }),
  z.object({ ...proposalBase, kind: z.literal("roadmap"), payload: RoadmapProposalPayload }),
]);
export type Proposal = z.infer<typeof Proposal>;

export const InterviewDetail = z.object({ session: MockSession, messages: z.array(MockMessage), proposals: z.array(Proposal) });
export type InterviewDetail = z.infer<typeof InterviewDetail>;

export const TurnResponse = z.object({ reply: MockMessage, proposals: z.array(Proposal), dropped: z.number().int().min(0) });
export type TurnResponse = z.infer<typeof TurnResponse>;

export const CoachMessage = z.object({
  id: z.uuid(),
  agent: CoachAgent,
  role: z.enum(["user", "model"]),
  text: z.string(),
  createdAt: z.coerce.date(),
});
export type CoachMessage = z.infer<typeof CoachMessage>;

export const CoachThread = z.object({ messages: z.array(CoachMessage), proposals: z.array(Proposal) });
export type CoachThread = z.infer<typeof CoachThread>;

export const CoachTurnResponse = z.object({ reply: CoachMessage, proposals: z.array(Proposal), dropped: z.number().int().min(0) });
export type CoachTurnResponse = z.infer<typeof CoachTurnResponse>;

export const AUTO_INSIGHT_TYPES = ["behind_goal", "streak_at_risk", "low_recall_topic", "best_window", "bpm_flat", "cards_overdue"] as const;
export const STREAK_DAY_STATES = ["active", "rest", "frozen", "missed"] as const;
export const SCORECARD_CRITERIA = ["correctness", "problem_solving", "communication", "depth", "hint_handling"] as const;

const Ratio = z.number().min(0).max(1);
const OptionalDate = IsoDate.nullable();

export const AutoInsight = z.object({
  type: z.enum(AUTO_INSIGHT_TYPES),
  severity: z.enum(["info", "warn"]),
  data: z.record(z.string(), z.unknown()),
});
export type AutoInsight = z.infer<typeof AutoInsight>;

export const InsightsSummary = z.object({
  forecast: z.object({
    pace: z.number().min(0),
    finish: OptionalDate,
    early: OptionalDate,
    late: OptionalDate,
    goal: IsoDate,
    daysAhead: z.number().int().nullable(),
  }),
  streak: z.object({
    current: Count,
    longest: Count,
    freezes: z.number().int().min(0).max(2),
    atRisk: z.boolean(),
    states: z.array(z.object({ date: IsoDate, state: z.enum(STREAK_DAY_STATES) })),
  }),
  revision: z.object({
    due: Count,
    overdue: Count,
    recall30d: Ratio.nullable(),
    byTopic: z.array(z.object({ topic: z.string(), recall: Ratio, reviews: Count })),
  }),
  insights: z.array(AutoInsight),
});
export type InsightsSummary = z.infer<typeof InsightsSummary>;

const BucketHour = z
  .number()
  .int()
  .min(0)
  .max(22)
  .refine((hour) => hour % 2 === 0);

export const InsightsCharts = z.object({
  planVsActual: z.array(z.object({ weekNo: z.number().int(), plannedMin: Count, doneMin: Count })),
  mockTrend: z.array(z.object({ date: IsoDate, score: z.number().min(1).max(5) })),
  skillRadar: z.array(z.object({ criterion: z.enum(SCORECARD_CRITERIA), score: z.number().min(1).max(5) })),
  timePatterns: z.object({
    buckets: z.array(z.object({ startHour: BucketHour, minutes: Count })),
    bestWindow: z.object({ startHour: BucketHour, endHour: z.number().int().min(2).max(24) }).nullable(),
  }),
  constellation: z.array(z.object({ topic: z.string(), mastered: z.boolean(), brightness: Ratio })),
});
export type InsightsCharts = z.infer<typeof InsightsCharts>;

export const SundayReport = z.object({
  week: z.object({ start: IsoDate, end: IsoDate }),
  doneMin: Count,
  plannedMin: Count,
  streak: Count,
  cardsReviewed: Count,
  recall: Ratio.nullable(),
  mocks: Count,
  bestBpm: Bpm.nullable(),
  insights: z.array(AutoInsight),
});
export type SundayReport = z.infer<typeof SundayReport>;

export const RestDayCreate = z.object({ date: IsoDate });
export type RestDayCreate = z.infer<typeof RestDayCreate>;

export const RestDay = z.object({ date: IsoDate });
export type RestDay = z.infer<typeof RestDay>;

const ConversationTitle = z.string().trim().min(1).max(120);

export const Conversation = z.object({
  id: z.uuid(),
  title: ConversationTitle,
  useMyData: z.boolean(),
  createdAt: z.coerce.date(),
  updatedAt: z.coerce.date(),
});
export type Conversation = z.infer<typeof Conversation>;

export const ConversationCreate = z.object({ title: ConversationTitle.optional(), useMyData: z.boolean().optional() });
export type ConversationCreate = z.infer<typeof ConversationCreate>;

export const ConversationUpdate = z.object({ title: ConversationTitle, useMyData: z.boolean() }).partial();
export type ConversationUpdate = z.infer<typeof ConversationUpdate>;

export const ChatMessage = z.object({
  id: z.uuid(),
  role: z.enum(["user", "model"]),
  text: z.string(),
  createdAt: z.coerce.date(),
});
export type ChatMessage = z.infer<typeof ChatMessage>;

export const ChatThread = z.object({ conversation: Conversation, messages: z.array(ChatMessage), proposals: z.array(Proposal).default([]) });
export type ChatThread = z.infer<typeof ChatThread>;

export const ChatDone = z.object({ messageId: z.uuid(), proposals: z.array(Proposal).default([]) });
export type ChatDone = z.infer<typeof ChatDone>;

export const ChatSend = z.object({ text: z.string().trim().min(1).max(4000) });
export type ChatSend = z.infer<typeof ChatSend>;

export const AccountDelete = z.object({ confirm: z.string().min(1).max(320) });
export type AccountDelete = z.infer<typeof AccountDelete>;

const ExportRows = z.array(z.record(z.string(), z.unknown()));

export const ExportResponse = z.object({
  exportedAt: z.coerce.date(),
  user: z.object({ email: z.string(), name: z.string(), createdAt: z.coerce.date() }),
  tracks: ExportRows,
  metrics: ExportRows,
  tasks: ExportRows,
  restDays: ExportRows,
  plans: ExportRows,
  phases: ExportRows,
  weeks: ExportRows,
  cards: ExportRows,
  reviewLogs: ExportRows,
  gaps: ExportRows,
  interviews: ExportRows,
  interviewMessages: ExportRows,
  proposals: ExportRows,
  agentRuns: ExportRows,
  coachMessages: ExportRows,
  applications: ExportRows,
  conversations: ExportRows,
  chatMessages: ExportRows,
  guitar: z.object({ exercises: ExportRows, tempoLogs: ExportRows, repertoire: ExportRows, sessions: ExportRows }),
});
export type ExportResponse = z.infer<typeof ExportResponse>;
