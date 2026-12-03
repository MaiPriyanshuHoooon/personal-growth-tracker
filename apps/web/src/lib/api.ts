import {
  ActivityDayResponse,
  AiUsage,
  Application,
  MetricCreate,
  MetricDefinition,
  Card,
  ChatDone,
  ChatThread,
  CoachThread,
  Conversation,
  CoachTurnResponse,
  DueResponse,
  GuitarExercise,
  InsightsCharts,
  InsightsSummary,
  PracticeSession,
  RepertoireItem,
  RestDay,
  SundayReport,
  TempoDetail,
  TempoLog,
  GapItem,
  InterviewDetail,
  MockSession,
  Proposal,
  TurnResponse,
  ActivityResponse,
  PlanResponse,
  RescheduleResponse,
  Task,
  TasksRangeResponse,
  TodayResponse,
  Track,
  type ApplicationCreateInput,
  type ApplicationUpdate,
  type CardCreate,
  type CoachAgent,
  type ConversationUpdate,
  type ExerciseCreate,
  type RepertoireCreate,
  type RepertoireUpdate,
  type SessionCreate,
  type TempoLogCreate,
  type GapCreate,
  type GapToCard,
  type InterviewCreate,
  type PhasePatch,
  type PlanPatch,
  type SeedRequest,
  type TaskCreate,
  type TaskPatch,
  type WeekCreate,
  type WeekPatch,
  type TaskMove,
  type TrackCreate,
  type TrackUpdate,
} from "@pgt/contracts";
import { z } from "zod";
import { API_CACHE_NAME } from "./sw-routes";

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly title: string,
  ) {
    super(title);
  }
}

export type AuthResult = { status: "ok" } | { status: "totp" } | { status: "error"; message: string };

const CACHE_MS = 30_000;
const cache = new Map<string, { at: number; response: Promise<Response> }>();

export const TASKS_CHANGED = "pgt:tasks-changed";

export const notifyTasksChanged = () => window.dispatchEvent(new Event(TASKS_CHANGED));

export const DATA_REFRESHED = "pgt:data-refreshed";
export const SIGNED_IN_KEY = "pgt-signed-in";
export const TOPICS_DONE_KEY = "pgt-topics-done";

const STORED_PREFIX = "pgt-read:";
const CHAT_WRITE = /^\/chat(\/|$)/;
const PERSISTED_READ = /^\/(today|tasks|plan|revision\/due|tracks|insights\/(summary|charts)|activity)(\?|$)/;

const storedRead = (path: string) => {
  try {
    return localStorage.getItem(STORED_PREFIX + path);
  } catch {
    return null;
  }
};

const STORED_READS_MAX = 40;

const storedKeys = () => Object.keys(localStorage).filter((key) => key.startsWith(STORED_PREFIX));

const storeRead = (path: string, body: string) => {
  try {
    const keys = storedKeys().filter((key) => key !== STORED_PREFIX + path);
    keys.slice(0, Math.max(0, keys.length - (STORED_READS_MAX - 1))).forEach((key) => localStorage.removeItem(key));
    localStorage.setItem(STORED_PREFIX + path, body);
  } catch {
    void 0;
  }
};

const forgetRead = (path: string) => {
  try {
    localStorage.removeItem(STORED_PREFIX + path);
  } catch {
    void 0;
  }
};

const forgetStoredReads = () => {
  try {
    storedKeys().forEach((key) => localStorage.removeItem(key));
  } catch {
    void 0;
  }
};

let generation = 0;

const forgetReads = () => {
  generation += 1;
  cache.clear();
  forgetStoredReads();
};

export const clearApiCache = forgetReads;

export const forgetSession = () => {
  forgetReads();
  try {
    localStorage.removeItem(SIGNED_IN_KEY);
    localStorage.removeItem(TOPICS_DONE_KEY);
  } catch {
    void 0;
  }
};

const persist = (path: string, response: Promise<Response>) => {
  const saved = storedRead(path);
  const started = generation;
  response.then(
    async (value) => {
      if (started !== generation) return;
      if (value.status === 404 || value.status === 410) {
        if (saved === null) return;
        forgetRead(path);
        window.dispatchEvent(new Event(DATA_REFRESHED));
        return;
      }
      if (!value.ok) return;
      const body = await value.clone().text();
      if (body === saved || started !== generation) return;
      storeRead(path, body);
      if (saved !== null) window.dispatchEvent(new Event(DATA_REFRESHED));
    },
    () => undefined,
  );
  if (saved === null) return response.then((value) => value.clone());
  return Promise.resolve(new Response(saved, { status: 200, headers: { "content-type": "application/json" } }));
};

const send = (path: string, method: string, body?: unknown) =>
  fetch(`/api${path}`, {
    method,
    credentials: "include",
    ...(body === undefined ? {} : { headers: { "content-type": "application/json" }, body: JSON.stringify(body) }),
  });

const request = (path: string, method = "GET", body?: unknown) => {
  if (method !== "GET") {
    return send(path, method, body).then((response) => {
      if (response.ok && CHAT_WRITE.test(path)) [...cache.keys()].filter((key) => CHAT_WRITE.test(key)).forEach((key) => cache.delete(key));
      else if (response.ok) forgetReads();
      return response;
    });
  }
  const hit = cache.get(path);
  if (hit && Date.now() - hit.at <= CACHE_MS) return hit.response.then((response) => response.clone());
  const response = send(path, method);
  const entry = { at: Date.now(), response };
  const drop = () => {
    if (cache.get(path) === entry) cache.delete(path);
  };
  response.then((value) => value.ok || drop(), drop);
  cache.set(path, entry);
  return PERSISTED_READ.test(path) ? persist(path, response) : response.then((value) => value.clone());
};

const authCall = async (path: string, body: unknown, rejected: string): Promise<AuthResult> => {
  let response: Response;
  try {
    response = await request(path, "POST", body);
  } catch {
    return { status: "error", message: "Check your connection and try again." };
  }
  if (response.status === 429) return { status: "error", message: "Too many attempts. Try again in a minute." };
  if (response.status >= 500) return { status: "error", message: "Something went wrong. Try again." };
  if (!response.ok) return { status: "error", message: rejected };
  const payload = (await response.json()) as { twoFactorRedirect?: boolean } | null;
  return payload?.twoFactorRedirect ? { status: "totp" } : { status: "ok" };
};

export const signIn = (email: string, password: string) =>
  authCall("/auth/sign-in/email", { email, password }, "Incorrect email or password.");

export const verifyTotp = (code: string) => authCall("/auth/two-factor/verify-totp", { code }, "That code didn't work.");

export const signUp = (name: string, email: string, password: string) =>
  authCall("/auth/sign-up/email", { name, email, password }, "Couldn't create the account.");

const forgetDevice = async () => {
  forgetSession();
  localStorage.removeItem(TICK_QUEUE_KEY);
  await globalThis.caches?.delete(API_CACHE_NAME).catch(() => undefined);
};

export const signOut = async () => {
  try {
    await request("/auth/sign-out", "POST", {});
  } finally {
    await forgetDevice();
  }
};

export const getSession = async () => {
  const response = await request("/auth/get-session");
  if (response.status >= 500) throw new ApiError(response.status, "");
  if (!response.ok) return null;
  return (await response.json()) as { user: { id: string; email: string; name: string } } | null;
};

export const downloadExport = async () => {
  const response = await send("/export", "GET");
  if (!response.ok) throw new ApiError(response.status, "");
  const filename = /filename="([^"]+)"/.exec(response.headers.get("content-disposition") ?? "")?.[1] ?? "growth-export.json";
  return { blob: await response.blob(), filename };
};

export const deleteAccount = async (confirm: string) => {
  const response = await send("/account", "DELETE", { confirm });
  if (!response.ok) throw new ApiError(response.status, "");
  await forgetDevice();
};

const payloadOf = async (response: Response) => {
  if (response.status === 204) return undefined;
  if (response.ok) return response.json() as Promise<unknown>;
  const problem = (await response.json().catch(() => ({}))) as { title?: string };
  throw new ApiError(response.status, problem.title ?? "");
};

export const listTracks = async () => Track.array().parse(await payloadOf(await request("/tracks")));

export const createTrack = async (input: TrackCreate) => Track.parse(await payloadOf(await request("/tracks", "POST", input)));

export const updateTrack = async (id: string, input: TrackUpdate) =>
  Track.parse(await payloadOf(await request(`/tracks/${id}`, "PATCH", input)));

export const deleteTrack = async (id: string) => {
  await payloadOf(await request(`/tracks/${id}`, "DELETE"));
};

export const listMetrics = async (trackId: string) =>
  MetricDefinition.array().parse(await payloadOf(await request(`/tracks/${trackId}/metrics`)));

export const createMetric = async (trackId: string, input: MetricCreate) =>
  MetricDefinition.parse(await payloadOf(await request(`/tracks/${trackId}/metrics`, "POST", input)));

export const deleteMetric = async (trackId: string, metricId: string) => {
  await payloadOf(await request(`/tracks/${trackId}/metrics/${metricId}`, "DELETE"));
};

export const getToday = async (date?: string) =>
  TodayResponse.parse(await payloadOf(await request(date ? `/today?date=${date}` : "/today")));

export const getTasks = async (from: string, to: string) =>
  TasksRangeResponse.parse(await payloadOf(await request(`/tasks?from=${from}&to=${to}`)));

export const createTask = async (input: TaskCreate) => Task.parse(await payloadOf(await request("/tasks", "POST", input)));

const TICK_QUEUE_KEY = "pgt-tick-queue";

const QueuedTick = z.object({ id: z.uuid(), action: z.enum(["complete", "uncomplete"]), at: z.number() });
type QueuedTick = z.infer<typeof QueuedTick>;

const readTickQueue = (): QueuedTick[] => {
  try {
    const parsed = z.array(QueuedTick).safeParse(JSON.parse(localStorage.getItem(TICK_QUEUE_KEY) ?? "[]"));
    return parsed.success ? parsed.data : [];
  } catch {
    return [];
  }
};

const writeTickQueue = (queue: QueuedTick[]) =>
  queue.length ? localStorage.setItem(TICK_QUEUE_KEY, JSON.stringify(queue)) : localStorage.removeItem(TICK_QUEUE_KEY);

const queueTick = (id: string, action: QueuedTick["action"]) => {
  writeTickQueue([...readTickQueue().filter((item) => item.id !== id), { id, action, at: Date.now() }]);
  return null;
};

const tick = async (id: string, action: QueuedTick["action"]) => {
  if (navigator.onLine === false) return queueTick(id, action);
  let response: Response;
  try {
    response = await request(`/tasks/${id}/${action}`, "POST");
  } catch {
    return queueTick(id, action);
  }
  return Task.parse(await payloadOf(response));
};

export const completeTask = (id: string) => tick(id, "complete");

export const uncompleteTask = (id: string) => tick(id, "uncomplete");

const SETTLED_STATUSES = [404, 500];

let flushing: Promise<void> | undefined;

const flushQueuedTicks = async () => {
  const settled: QueuedTick[] = [];
  for (const item of readTickQueue()) {
    try {
      const response = await request(`/tasks/${item.id}/${item.action}`, "POST");
      if (!response.ok && !SETTLED_STATUSES.includes(response.status)) break;
      settled.push(item);
    } catch {
      break;
    }
  }
  if (!settled.length) return;
  writeTickQueue(readTickQueue().filter((item) => !settled.some((done) => done.id === item.id && done.at === item.at)));
  notifyTasksChanged();
};

export const flushTickQueue = () => {
  flushing ??= flushQueuedTicks().finally(() => {
    flushing = undefined;
  });
  return flushing;
};

export const startTickSync = () => {
  const flushAgain = () => void flushTickQueue().then(flushTickQueue);
  void flushTickQueue();
  window.addEventListener("online", flushAgain);
  return () => window.removeEventListener("online", flushAgain);
};

const announced = <T>(value: T) => {
  notifyTasksChanged();
  return value;
};

const planWrite = async (path: string, method: string, body?: unknown) =>
  announced(PlanResponse.parse(await payloadOf(await request(path, method, body))));

export const seedPlan = (input?: SeedRequest) => planWrite("/plan/seed", "POST", input);

export const updatePlan = (input: PlanPatch) => planWrite("/plan", "PATCH", input);

export const updatePhase = (number: number, input: PhasePatch) => planWrite(`/plan/phases/${number}`, "PATCH", input);

export const addPhase = (input: { name: string; targets?: string; checkpoint?: string }) => planWrite("/plan/phases", "POST", input);

export const deletePhase = (number: number) => planWrite(`/plan/phases/${number}`, "DELETE");

export const addWeek = (input: WeekCreate) => planWrite("/plan/weeks", "POST", input);

export const updateWeek = (weekNo: number, input: WeekPatch) => planWrite(`/plan/weeks/${weekNo}`, "PATCH", input);

export const deleteWeek = (weekNo: number) => planWrite(`/plan/weeks/${weekNo}`, "DELETE");

export const deletePlan = async () => {
  await payloadOf(await request("/plan", "DELETE"));
  announced(undefined);
};

export const updateTask = async (id: string, input: TaskPatch) =>
  announced(Task.parse(await payloadOf(await request(`/tasks/${id}`, "PATCH", input))));

export const deleteTask = async (id: string) => {
  await payloadOf(await request(`/tasks/${id}`, "DELETE"));
  announced(undefined);
};

export const getPlan = async () => PlanResponse.parse(await payloadOf(await request("/plan")));

export const reschedule = async (date?: string) =>
  RescheduleResponse.parse(await payloadOf(await request("/plan/reschedule", "POST", date ? { date } : undefined)));

export const moveTask = async (id: string, input: TaskMove) => Task.parse(await payloadOf(await request(`/tasks/${id}/move`, "PATCH", input)));

export const getActivity = async (from: string, to: string) =>
  ActivityResponse.parse(await payloadOf(await request(`/activity?from=${from}&to=${to}`)));

export const getActivityDay = async (date: string) => ActivityDayResponse.parse(await payloadOf(await request(`/activity/${date}`)));

export const getDue = async (date?: string) => DueResponse.parse(await payloadOf(await request(date ? `/revision/due?date=${date}` : "/revision/due")));

export const createCard = async (input: Omit<CardCreate, "source"> & Partial<Pick<CardCreate, "source">>) => Card.parse(await payloadOf(await request("/cards", "POST", input)));

export const reviewCard = async (id: string, grade: "pass" | "miss") =>
  Card.parse(await payloadOf(await request(`/cards/${id}/review`, "POST", { grade })));

export const listGaps = async () => GapItem.array().parse(await payloadOf(await request("/gaps")));

export const createGap = async (input: GapCreate) => GapItem.parse(await payloadOf(await request("/gaps", "POST", input)));

export const gapToCard = async (id: string, input: GapToCard) => Card.parse(await payloadOf(await request(`/gaps/${id}/card`, "POST", input)));

export const startInterview = async (input: InterviewCreate) => InterviewDetail.parse(await payloadOf(await request("/interviews", "POST", input)));

export const listInterviews = async () => MockSession.array().parse(await payloadOf(await request("/interviews")));

export const getInterview = async (id: string) => InterviewDetail.parse(await payloadOf(await request(`/interviews/${id}`)));

export const sendTurn = async (id: string, message: string) =>
  TurnResponse.parse(await payloadOf(await request(`/interviews/${id}/turn`, "POST", { message })));

export const askHint = async (id: string) => TurnResponse.parse(await payloadOf(await request(`/interviews/${id}/hint`, "POST")));

export const finishInterview = async (id: string) => TurnResponse.parse(await payloadOf(await request(`/interviews/${id}/finish`, "POST")));

export const approveProposal = async (id: string) => Proposal.parse(await payloadOf(await request(`/proposals/${id}/approve`, "POST")));

export const rejectProposal = async (id: string) => Proposal.parse(await payloadOf(await request(`/proposals/${id}/reject`, "POST")));

export const listExercises = async () => GuitarExercise.array().parse(await payloadOf(await request("/guitar/exercises")));

export const createExercise = async (input: ExerciseCreate) =>
  GuitarExercise.parse(await payloadOf(await request("/guitar/exercises", "POST", input)));

export const deleteExercise = async (id: string) => {
  await payloadOf(await request(`/guitar/exercises/${id}`, "DELETE"));
};

export const getTempo = async (id: string) => TempoDetail.parse(await payloadOf(await request(`/guitar/exercises/${id}/tempo`)));

export const logTempo = async (id: string, input: TempoLogCreate) =>
  TempoLog.parse(await payloadOf(await request(`/guitar/exercises/${id}/tempo`, "POST", input)));

export const listRepertoire = async () => RepertoireItem.array().parse(await payloadOf(await request("/guitar/repertoire")));

export const createRepertoire = async (input: Pick<RepertoireCreate, "title"> & Partial<RepertoireCreate>) =>
  RepertoireItem.parse(await payloadOf(await request("/guitar/repertoire", "POST", input)));

export const updateRepertoire = async (id: string, input: RepertoireUpdate) =>
  RepertoireItem.parse(await payloadOf(await request(`/guitar/repertoire/${id}`, "PATCH", input)));

export const deleteRepertoire = async (id: string) => {
  await payloadOf(await request(`/guitar/repertoire/${id}`, "DELETE"));
};

export const logSession = async (input: Pick<SessionCreate, "minutes"> & Partial<SessionCreate>) =>
  PracticeSession.parse(await payloadOf(await request("/guitar/sessions", "POST", input)));

export const getCoach = async (agent: CoachAgent) => CoachThread.parse(await payloadOf(await request(`/coach/${agent}`)));

export const sendCoachTurn = async (agent: CoachAgent, message: string) =>
  CoachTurnResponse.parse(await payloadOf(await request(`/coach/${agent}/turn`, "POST", { message })));

const withQuery = (path: string, name: string, value?: string) => (value ? `${path}?${name}=${value}` : path);

export const getInsightsSummary = async (date?: string) =>
  InsightsSummary.parse(await payloadOf(await request(withQuery("/insights/summary", "date", date))));

export const getInsightsCharts = async (date?: string) =>
  InsightsCharts.parse(await payloadOf(await request(withQuery("/insights/charts", "date", date))));

export const getSundayReport = async (week?: string) =>
  SundayReport.parse(await payloadOf(await request(withQuery("/insights/report", "week", week))));

export const listRestDays = async () => RestDay.array().parse(await payloadOf(await request("/rest-days")));

export const addRestDay = async (date: string) => RestDay.parse(await payloadOf(await request("/rest-days", "POST", { date })));

export const removeRestDay = async (date: string) => {
  await payloadOf(await request(`/rest-days/${date}`, "DELETE"));
};

export const listApplications = async () => Application.array().parse(await payloadOf(await request("/career/applications")));

export const createApplication = async (input: ApplicationCreateInput) =>
  Application.parse(await payloadOf(await request("/career/applications", "POST", input)));

export const updateApplication = async (id: string, patch: ApplicationUpdate) =>
  Application.parse(await payloadOf(await request(`/career/applications/${id}`, "PATCH", patch)));

export const deleteApplication = async (id: string) => {
  await payloadOf(await request(`/career/applications/${id}`, "DELETE"));
};

export const getAiUsage = async (days?: number) =>
  AiUsage.parse(await payloadOf(await request(withQuery("/ai/usage", "days", days === undefined ? undefined : String(days)))));

export const createConversation = async (title?: string, useMyData?: boolean) =>
  Conversation.parse(
    await payloadOf(await request("/chat", "POST", { ...(title === undefined ? {} : { title }), ...(useMyData === undefined ? {} : { useMyData }) })),
  );

export const listConversations = async () => Conversation.array().parse(await payloadOf(await request("/chat")));

export const getConversation = async (id: string) => ChatThread.parse(await payloadOf(await request(`/chat/${id}`)));

export const updateConversation = async (id: string, input: ConversationUpdate) =>
  Conversation.parse(await payloadOf(await request(`/chat/${id}`, "PATCH", input)));

export const deleteConversation = async (id: string) => {
  await payloadOf(await request(`/chat/${id}`, "DELETE"));
};

const STREAM_INTERRUPTED = "The reply was interrupted";

const parseSseBlock = (block: string) => {
  const fields = block.split("\n");
  const event = fields.find((field) => field.startsWith("event: "))?.slice(7);
  const data = fields.find((field) => field.startsWith("data: "))?.slice(6);
  return event && data ? { event, data: JSON.parse(data) as unknown } : undefined;
};

export const streamChat = async (id: string, text: string, onDelta: (text: string) => void) => {
  const response = await request(`/chat/${id}/messages`, "POST", { text });
  if (!response.ok || !response.body) return ChatDone.parse(await payloadOf(response));
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += value;
    const blocks = buffer.split("\n\n");
    buffer = blocks.pop() ?? "";
    for (const block of blocks) {
      const parsed = parseSseBlock(block);
      if (parsed?.event === "delta") onDelta((parsed.data as { text: string }).text);
      if (parsed?.event === "done") return ChatDone.parse(parsed.data);
      if (parsed?.event === "error") throw new ApiError(502, (parsed.data as { title: string }).title);
    }
  }
  throw new ApiError(502, STREAM_INTERRUPTED);
};
