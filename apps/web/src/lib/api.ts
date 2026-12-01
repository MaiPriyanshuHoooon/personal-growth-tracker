import {
  ActivityDayResponse,
  AiUsage,
  Application,
  MetricCreate,
  MetricDefinition,
  Card,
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
  type TaskCreate,
  type TaskMove,
  type TrackCreate,
  type TrackUpdate,
} from "@pgt/contracts";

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
const LINKED = ["today", "tasks", "plan"];
const cache = new Map<string, { at: number; response: Promise<Response> }>();

const segmentOf = (path: string) => path.split(/[/?]/)[1] ?? "";

const invalidate = (path: string) => {
  const segment = segmentOf(path);
  const group = LINKED.includes(segment) ? LINKED : [segment];
  for (const key of [...cache.keys()]) if (group.includes(segmentOf(key))) cache.delete(key);
};

export const TASKS_CHANGED = "pgt:tasks-changed";

export const notifyTasksChanged = () => window.dispatchEvent(new Event(TASKS_CHANGED));

export const clearApiCache = () => cache.clear();

const send = (path: string, method: string, body?: unknown) =>
  fetch(`/api${path}`, {
    method,
    credentials: "include",
    ...(body === undefined ? {} : { headers: { "content-type": "application/json" }, body: JSON.stringify(body) }),
  });

const request = (path: string, method = "GET", body?: unknown) => {
  if (method !== "GET") {
    invalidate(path);
    return send(path, method, body).finally(() => invalidate(path));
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
  return response.then((value) => value.clone());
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

export const signOut = async () => {
  await request("/auth/sign-out", "POST", {});
};

export const getSession = async () => {
  const response = await request("/auth/get-session");
  if (!response.ok) return null;
  return (await response.json()) as { user: { id: string; email: string; name: string } } | null;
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

export const completeTask = async (id: string) => Task.parse(await payloadOf(await request(`/tasks/${id}/complete`, "POST")));

export const uncompleteTask = async (id: string) => Task.parse(await payloadOf(await request(`/tasks/${id}/uncomplete`, "POST")));

export const seedPlan = async () => PlanResponse.parse(await payloadOf(await request("/plan/seed", "POST")));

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

export const createConversation = async (title?: string) =>
  Conversation.parse(await payloadOf(await request("/chat", "POST", title === undefined ? {} : { title })));

export const listConversations = async () => Conversation.array().parse(await payloadOf(await request("/chat")));

export const getConversation = async (id: string) => ChatThread.parse(await payloadOf(await request(`/chat/${id}`)));

export const updateConversation = async (id: string, input: ConversationUpdate) =>
  Conversation.parse(await payloadOf(await request(`/chat/${id}`, "PATCH", input)));

export const deleteConversation = async (id: string) => {
  await payloadOf(await request(`/chat/${id}`, "DELETE"));
};

const STREAM_INTERRUPTED = "The reply was interrupted";

type ChatDone = { messageId: string };

const parseSseBlock = (block: string) => {
  const fields = block.split("\n");
  const event = fields.find((field) => field.startsWith("event: "))?.slice(7);
  const data = fields.find((field) => field.startsWith("data: "))?.slice(6);
  return event && data ? { event, data: JSON.parse(data) as unknown } : undefined;
};

export const streamChat = async (id: string, text: string, onDelta: (text: string) => void) => {
  const response = await request(`/chat/${id}/messages`, "POST", { text });
  if (!response.ok || !response.body) return (await payloadOf(response)) as ChatDone;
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
      if (parsed?.event === "done") return parsed.data as ChatDone;
      if (parsed?.event === "error") throw new ApiError(502, (parsed.data as { title: string }).title);
    }
  }
  throw new ApiError(502, STREAM_INTERRUPTED);
};
