import { onTestFinished, vi } from "vitest";
import { TASKS_CHANGED, clearApiCache } from "./api";

export const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

export const problem = (status: number, title: string) =>
  new Response(JSON.stringify({ type: "about:blank", title, status }), {
    status,
    headers: { "content-type": "application/problem+json" },
  });

export const never = () => new Promise<Response>(() => undefined);

type Handler = (body: unknown) => Response | Promise<Response>;

export const requestOf = (call: unknown[]) => {
  const [input, init = {}] = call as [RequestInfo | URL, RequestInit | undefined];
  return {
    url: String(input),
    method: (init.method ?? "GET").toUpperCase(),
    credentials: init.credentials,
    contentType: new Headers(init.headers).get("content-type"),
    body: typeof init.body === "string" ? (JSON.parse(init.body) as unknown) : undefined,
  };
};

export const stubFetch = (routes: Record<string, Handler>) => {
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const { url, method, body } = requestOf([input, init]);
    const handler = routes[`${method} ${url}`];
    return handler ? handler(body) : problem(404, "Not Found");
  });
  clearApiCache();
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
};

export const listenForTasksChanged = () => {
  const listener = vi.fn();
  window.addEventListener(TASKS_CHANGED, listener);
  onTestFinished(() => window.removeEventListener(TASKS_CHANGED, listener));
  return listener;
};

export const callsTo = (fetchMock: ReturnType<typeof stubFetch>, method: string, url: string) =>
  fetchMock.mock.calls.map(requestOf).filter((r) => r.method === method && r.url === url);

export const user = { id: "user-1", name: "Priya", email: "priya@example.com" };
export const sessionBody = { session: { id: "s-1", userId: user.id }, user };

export const trackJson = (overrides: Record<string, unknown> = {}) => ({
  id: "11111111-1111-4111-8111-111111111111",
  name: "DSA",
  template: "course",
  color: "spruce",
  parentId: null,
  createdAt: "2026-11-01T00:00:00.000Z",
  updatedAt: "2026-11-01T00:00:00.000Z",
  ...overrides,
});

export const METRIC_ID = "55555555-5555-4555-8555-555555555555";

export const metricJson = (overrides: Record<string, unknown> = {}) => ({
  id: METRIC_ID,
  trackId: "11111111-1111-4111-8111-111111111111",
  key: "time",
  label: "Time",
  type: "duration",
  unit: "minutes",
  ...overrides,
});

export type TaskJson = { id: string; title: string; minutes: number; status: string; [field: string]: unknown };

export const taskJson = (overrides: Record<string, unknown> = {}): TaskJson => ({
  id: "44444444-4444-4444-8444-444444444444",
  trackId: "11111111-1111-4111-8111-111111111111",
  plannedDate: "2026-11-30",
  startLocal: null,
  minutes: 30,
  title: "Active recall",
  position: 0,
  status: "open",
  completedAt: null,
  originalDate: null,
  detail: null,
  createdAt: "2026-11-30T00:00:00.000Z",
  updatedAt: "2026-11-30T00:00:00.000Z",
  ...overrides,
});

export const todayJson = (tasks: TaskJson[], date = "2026-11-30") => ({
  date,
  tasks,
  totals: {
    plannedMinutes: tasks.reduce((sum, t) => sum + t.minutes, 0),
    doneMinutes: tasks.filter((t) => t.status === "done").reduce((sum, t) => sum + t.minutes, 0),
    doneCount: tasks.filter((t) => t.status === "done").length,
    totalCount: tasks.length,
  },
});

export const addDays = (isoDate: string, days: number) =>
  new Date(Date.parse(`${isoDate}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

const PHASES = [
  { number: 1, name: "AI engineering", startDate: "2026-11-30", endDate: "2027-01-03", checkpoint: "Capstones and badge lab", weeks: [1, 5] },
  { number: 2, name: "DSA, backend, design", startDate: "2027-01-04", endDate: "2027-03-28", checkpoint: "About 100 problems, 8 designs, mini API started", weeks: [6, 17] },
  { number: 3, name: "Depth and project", startDate: "2027-03-29", endDate: "2027-05-30", checkpoint: "About 220 problems, 15 designs, deployed service, applications out", weeks: [18, 26] },
  { number: 4, name: "Interview sprint", startDate: "2027-05-31", endDate: "2027-07-25", checkpoint: "Offers", weeks: [27, 34] },
] as const;

const fixtureId = (kind: number, n: number) => `00000000-0000-4000-8000-${kind}${String(n).padStart(11, "0")}`;

export const planJson = () => ({
  plan: { id: "77777777-7777-4777-8777-777777777777", name: "Job-switch roadmap", startDate: "2026-11-30", endDate: "2027-07-25", dailyCapacityMin: 120 },
  phases: PHASES.map(({ number, name, startDate, endDate, checkpoint }) => ({ id: fixtureId(1, number), number, name, startDate, endDate, checkpoint, targets: `Targets ${number}` })),
  weeks: Array.from({ length: 34 }, (_, i) => ({
    id: fixtureId(2, i + 1),
    weekNo: i + 1,
    phaseNumber: PHASES.find((p) => i + 1 >= p.weeks[0] && i + 1 <= p.weeks[1])!.number,
    startDate: addDays("2026-11-30", i * 7),
    topics: `Topics for week ${i + 1}`,
    totalTasks: 25,
    doneTasks: 0,
  })),
  checkpoints: PHASES.map((p) => ({ date: p.endDate, title: p.checkpoint })),
  progress: { totalTasks: 850, doneTasks: 0 },
});

export const activityDayJson = (date: string, doneMinutes = 0, extra: Record<string, number> = {}) => ({
  date,
  doneMinutes,
  doneCount: doneMinutes > 0 ? 1 : 0,
  plannedMinutes: doneMinutes,
  ...extra,
});

export const SESSION_ID = "12121212-1212-4212-8212-121212121212";
export const PROPOSAL_ID = "34343434-3434-4434-8434-343434343434";

export const mockSessionJson = (overrides: Record<string, unknown> = {}) => ({
  id: SESSION_ID,
  roundType: "dsa",
  week: 3,
  status: "active",
  scorecard: null,
  createdAt: "2026-11-30T04:00:00.000Z",
  completedAt: null,
  ...overrides,
});

let messageCount = 0;

export const mockMessageJson = (role: "user" | "model", text: string) => {
  messageCount += 1;
  return {
    id: `56565656-5656-4656-8656-${String(messageCount).padStart(12, "0")}`,
    sessionId: SESSION_ID,
    role,
    text,
    createdAt: "2026-11-30T04:00:00.000Z",
  };
};

const criterion = (score: number, evidence: string) => ({ score, evidence });

export const scorecardJson = () => ({
  criteria: {
    correctness: criterion(4, "Correct BFS"),
    problem_solving: criterion(3, "Needed a nudge"),
    communication: criterion(5, "Clear narration"),
    depth: criterion(2, "Skipped complexity"),
    hint_handling: criterion(3, "Used one hint well"),
  },
  signal: "borderline",
  gaps: [
    { topic: "Union find", relearn: "Week 4 notes" },
    { topic: "Topological sort", relearn: "Week 5 notes" },
    { topic: "Heaps", relearn: "Week 2 notes" },
  ],
  model_answers: [],
  flashcards: [
    { front: "When is BFS optimal?", back: "Unweighted shortest paths" },
    { front: "Dijkstra fails with?", back: "Negative edges" },
    { front: "Heapify cost?", back: "O(n)" },
  ],
});

export const cardsProposalJson = (cards: { front: string; back: string }[], overrides: Record<string, unknown> = {}) => ({
  id: PROPOSAL_ID,
  sourceSessionId: SESSION_ID,
  kind: "cards",
  payload: { cards },
  status: "pending",
  createdAt: "2026-11-30T04:00:00.000Z",
  decidedAt: null,
  ...overrides,
});

export const scorecardProposalJson = (overrides: Record<string, unknown> = {}) => ({
  ...cardsProposalJson([]),
  kind: "scorecard",
  payload: { scorecard: scorecardJson() },
  ...overrides,
});

export const interviewDetailJson = (messages: unknown[], proposals: unknown[] = [], session: Record<string, unknown> = {}) => ({
  session: mockSessionJson(session),
  messages,
  proposals,
});

export const turnResponseJson = (replyText: string, proposals: unknown[] = [], dropped = 0) => ({
  reply: mockMessageJson("model", replyText),
  proposals,
  dropped,
});

export const EXERCISE_ID = "78787878-7878-4878-8878-787878787878";
export const SONG_ID = "90909090-9090-4090-8090-909090909090";
export const PLAN_PROPOSAL_ID = "23232323-2323-4323-8323-232323232323";

export const exerciseJson = (overrides: Record<string, unknown> = {}) => ({
  id: EXERCISE_ID,
  name: "Spider walk",
  kind: "technique",
  targetBpm: 120,
  createdAt: "2026-11-30T04:00:00.000Z",
  ...overrides,
});

let tempoLogCount = 0;

export const tempoLogJson = (bpm: number, clean: boolean, exerciseId = EXERCISE_ID) => {
  tempoLogCount += 1;
  return {
    id: `67676767-6767-4767-8767-${String(tempoLogCount).padStart(12, "0")}`,
    exerciseId,
    bpm,
    clean,
    loggedOn: "2026-11-30",
    createdAt: "2026-11-30T04:00:00.000Z",
  };
};

export const tempoDetailJson = (
  exercise: Record<string, unknown> = exerciseJson(),
  logs: unknown[] = [],
  best: number | null = null,
  suggested: number | null = null,
) => ({ exercise, logs, best, suggested });

export const repertoireJson = (overrides: Record<string, unknown> = {}) => ({
  id: SONG_ID,
  title: "Blackbird",
  artist: "The Beatles",
  status: "learning",
  tabUrl: null,
  createdAt: "2026-11-30T04:00:00.000Z",
  updatedAt: "2026-11-30T04:00:00.000Z",
  ...overrides,
});

export const practiceSessionJson = (minutes: number, note = "") => ({
  id: "45454545-4545-4545-8545-454545454545",
  minutes,
  note,
  loggedOn: "2026-11-30",
  createdAt: "2026-11-30T04:00:00.000Z",
});

let coachMessageCount = 0;

export const coachMessageJson = (role: "user" | "model", text: string) => {
  coachMessageCount += 1;
  return {
    id: `89898989-8989-4989-8989-${String(coachMessageCount).padStart(12, "0")}`,
    agent: "guitar_coach",
    role,
    text,
    createdAt: "2026-11-30T04:00:00.000Z",
  };
};

export const guitarPlan = () => ({
  weeks: [
    { week: 1, days: [{ offset: 0, title: "Chromatic warm-up", minutes: 15 }, { offset: 2, title: "G major scale", minutes: 20 }] },
    { week: 2, days: [{ offset: 9, title: "Barre chords", minutes: 30 }] },
  ],
});

export const planProposalJson = (overrides: Record<string, unknown> = {}) => ({
  id: PLAN_PROPOSAL_ID,
  sourceSessionId: null,
  agent: "guitar_coach",
  kind: "plan",
  payload: guitarPlan(),
  status: "pending",
  createdAt: "2026-11-30T04:00:00.000Z",
  decidedAt: null,
  ...overrides,
});

export const coachThreadJson = (messages: unknown[] = [], proposals: unknown[] = []) => ({ messages, proposals });

export const coachTurnJson = (replyText: string, proposals: unknown[] = [], dropped = 0) => ({
  reply: coachMessageJson("model", replyText),
  proposals,
  dropped,
});

export const forecastJson = (overrides: Record<string, unknown> = {}) => ({
  pace: 60,
  finish: "2026-12-10",
  early: "2026-12-08",
  late: "2026-12-14",
  goal: "2027-07-25",
  daysAhead: 227,
  ...overrides,
});

export const streakJson = (overrides: Record<string, unknown> = {}) => ({
  current: 4,
  longest: 9,
  freezes: 2,
  atRisk: false,
  states: [{ date: "2026-11-29", state: "active" }],
  ...overrides,
});

export const revisionHealthJson = (overrides: Record<string, unknown> = {}) => ({
  due: 2,
  overdue: 1,
  recall30d: 0.75,
  byTopic: [
    { topic: "Graphs", recall: 0.5, reviews: 6 },
    { topic: "Heaps", recall: 1, reviews: 3 },
  ],
  ...overrides,
});

export const insightJson = (type: string, data: Record<string, unknown>, severity: "info" | "warn" = "warn") => ({ type, severity, data });

export const insightsSummaryJson = (overrides: Record<string, unknown> = {}) => ({
  forecast: forecastJson(),
  streak: streakJson(),
  revision: revisionHealthJson(),
  insights: [],
  ...overrides,
});

const BUCKET_HOURS = [0, 2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22];

export const insightsChartsJson = (overrides: Record<string, unknown> = {}) => ({
  planVsActual: [
    { weekNo: 1, plannedMin: 600, doneMin: 450 },
    { weekNo: 2, plannedMin: 540, doneMin: 0 },
  ],
  mockTrend: [
    { date: "2026-11-27", score: 3.4 },
    { date: "2026-11-30", score: 4.2 },
  ],
  skillRadar: [
    { criterion: "correctness", score: 4 },
    { criterion: "problem_solving", score: 3 },
    { criterion: "communication", score: 5 },
    { criterion: "depth", score: 2 },
    { criterion: "hint_handling", score: 3.5 },
  ],
  timePatterns: {
    buckets: BUCKET_HOURS.map((startHour) => ({ startHour, minutes: startHour === 6 ? 75 : startHour === 20 ? 20 : 0 })),
    bestWindow: { startHour: 6, endHour: 8 },
  },
  constellation: [
    { topic: "Graphs", mastered: true, brightness: 1 },
    { topic: "Heaps", mastered: false, brightness: 0.5 },
    { topic: "Tries", mastered: false, brightness: 0 },
  ],
  ...overrides,
});

export const sundayReportJson = (overrides: Record<string, unknown> = {}) => ({
  week: { start: "2026-11-23", end: "2026-11-29" },
  doneMin: 105,
  plannedMin: 120,
  streak: 4,
  cardsReviewed: 6,
  recall: 0.83,
  mocks: 1,
  bestBpm: 90,
  insights: [],
  ...overrides,
});

export const APPLICATION_ID = "abababab-abab-4bab-8bab-abababababab";

let applicationCount = 0;

export const applicationJson = (overrides: Record<string, unknown> = {}) => {
  applicationCount += 1;
  return {
    id: `cdcdcdcd-cdcd-4dcd-8dcd-${String(applicationCount).padStart(12, "0")}`,
    company: "Stripe",
    role: "Backend engineer",
    stage: "wishlist",
    referral: "",
    notes: "",
    appliedOn: null,
    position: 0,
    createdAt: "2026-11-30T04:00:00.000Z",
    updatedAt: "2026-11-30T04:00:00.000Z",
    ...overrides,
  };
};

export const aiUsageDaysJson = (count = 30, end = "2026-11-30", filled: Record<string, [number, number]> = {}) =>
  Array.from({ length: count }, (_, i) => {
    const date = addDays(end, i - count + 1);
    const [requests, tokens] = filled[date] ?? [0, 0];
    return { date, requests, tokens };
  });

export const aiUsageJson = (overrides: Record<string, unknown> = {}) => ({
  today: { requests: 3, tokens: 265, limits: { requests: 40, tokens: 200000 } },
  byDay: aiUsageDaysJson(30, "2026-11-30", { "2026-11-28": [1, 120], "2026-11-29": [1, 40], "2026-11-30": [3, 265] }),
  byAgent: [
    { agent: "guitar_coach", requests: 4, tokens: 305 },
    { agent: "interviewer", requests: 1, tokens: 120 },
  ],
  ...overrides,
});

export const agentProposalJson = (agent: string, kind: string, payload: unknown, overrides: Record<string, unknown> = {}) => ({
  ...planProposalJson(),
  agent,
  kind,
  payload,
  ...overrides,
});

export const rescheduleProposalJson = (overrides: Record<string, unknown> = {}) =>
  agentProposalJson("planner", "reschedule", { moves: [{ taskId: "44444444-4444-4444-8444-444444444444", date: "2026-12-05" }, { taskId: "55555555-5555-4555-8555-555555555555", date: "2026-12-06" }] }, overrides);

export const trackProposalJson = (overrides: Record<string, unknown> = {}) =>
  agentProposalJson("skill_architect", "track", { name: "Rust", template: "skill", metrics: [{ label: "Minutes", type: "duration" }, { label: "Exercises", type: "count" }] }, overrides);

export const agentCardsProposalJson = (overrides: Record<string, unknown> = {}) =>
  agentProposalJson("revision_coach", "cards", { cards: [{ front: "What is a borrow?", back: "A reference" }, { front: "Lifetimes?", back: "Scopes of validity" }] }, overrides);

export const applicationProposalJson = (overrides: Record<string, unknown> = {}) =>
  agentProposalJson("career_coach", "application", { company: "Stripe", role: "Backend engineer", stage: "applied" }, overrides);

export const CONVERSATION_ID = "efefefef-efef-4fef-8fef-efefefefefef";

let conversationCount = 0;

export const conversationJson = (overrides: Record<string, unknown> = {}) => {
  conversationCount += 1;
  return {
    id: `efefefef-efef-4fef-8fef-${String(conversationCount).padStart(12, "0")}`,
    title: "New chat",
    useMyData: false,
    createdAt: "2026-11-30T04:00:00.000Z",
    updatedAt: "2026-11-30T04:00:00.000Z",
    ...overrides,
  };
};

let chatMessageCount = 0;

export const chatMessageJson = (role: "user" | "model", text: string) => {
  chatMessageCount += 1;
  return { id: `dededede-dede-4ede-8ede-${String(chatMessageCount).padStart(12, "0")}`, role, text, createdAt: "2026-11-30T04:00:00.000Z" };
};

export const chatThreadJson = (conversation: Record<string, unknown>, messages: unknown[] = [], proposals: unknown[] = []) => ({ conversation, messages, proposals });

export const roadmapProposalJson = (ops: unknown[], overrides: Record<string, unknown> = {}) => ({
  id: PROPOSAL_ID,
  sourceSessionId: null,
  agent: "chat",
  kind: "roadmap",
  payload: { summary: "Reshape the roadmap", ops },
  status: "pending",
  createdAt: "2026-11-30T04:00:00.000Z",
  decidedAt: null,
  ...overrides,
});

export const sseChunk = (event: string, data: unknown) => `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;

export const sseStream = () => {
  let controller!: ReadableStreamDefaultController<Uint8Array>;
  const body = new ReadableStream<Uint8Array>({
    start(c) {
      controller = c;
    },
  });
  return {
    response: () => new Response(body, { status: 200, headers: { "content-type": "text/event-stream" } }),
    push: (chunk: string) => controller.enqueue(new TextEncoder().encode(chunk)),
    close: () => controller.close(),
  };
};

export const sseResponse = (...chunks: string[]) => {
  const stream = sseStream();
  chunks.forEach(stream.push);
  stream.close();
  return stream.response();
};
