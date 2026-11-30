import { z } from "zod";

export const HealthResponse = z.object({ status: z.literal("ok") });
export type HealthResponse = z.infer<typeof HealthResponse>;

export const ApiEnv = z.object({
  API_PORT: z.coerce.number().int().min(1).max(65535).default(8787),
  HOST: z.string().min(1).default("127.0.0.1"),
  BETTER_AUTH_SECRET: z.string().min(32).optional(),
  BETTER_AUTH_URL: z.url().optional(),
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

export const RescheduleRequest = z.object({ date: IsoDate.optional() }).optional();
export type RescheduleRequest = z.infer<typeof RescheduleRequest>;

export const RescheduleResponse = z.object({ moved: z.number().int().min(0) });
export type RescheduleResponse = z.infer<typeof RescheduleResponse>;

const Count = z.number().int().min(0);

export const PlanResponse = z.object({
  plan: z.object({ id: z.uuid(), name: z.string(), startDate: IsoDate, endDate: IsoDate, dailyCapacityMin: z.number().int() }),
  phases: z.array(
    z.object({ number: z.number().int(), name: z.string(), startDate: IsoDate, endDate: IsoDate, targets: z.string(), checkpoint: z.string() }),
  ),
  weeks: z.array(
    z.object({ weekNo: z.number().int(), phaseNumber: z.number().int(), startDate: IsoDate, topics: z.string(), totalTasks: Count, doneTasks: Count }),
  ),
  checkpoints: z.array(z.object({ date: IsoDate, title: z.string() })),
  progress: z.object({ totalTasks: Count, doneTasks: Count }),
});
export type PlanResponse = z.infer<typeof PlanResponse>;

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
export const CARD_SOURCES = ["manual", "gap", "mock"] as const;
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
