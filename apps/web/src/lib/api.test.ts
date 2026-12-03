import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { TaskCreate, TrackCreate, TrackUpdate } from "@pgt/contracts";
import {
  ApiError,
  DATA_REFRESHED,
  SIGNED_IN_KEY,
  TOPICS_DONE_KEY,
  deleteAccount,
  clearApiCache,
  getTasks,
  completeTask,
  flushTickQueue,
  startTickSync,
  createTask,
  createTrack,
  deleteTrack,
  createCard,
  createGap,
  gapToCard,
  getDue,
  listGaps,
  reviewCard,
  getActivity,
  getActivityDay,
  getPlan,
  getSession,
  getToday,
  moveTask,
  reschedule,
  seedPlan,
  listTracks,
  signIn,
  signOut,
  signUp,
  uncompleteTask,
  updateTrack,
  verifyTotp,
  startInterview,
  getInterview,
  listInterviews,
  sendTurn,
  askHint,
  finishInterview,
  approveProposal,
  rejectProposal,
  listExercises,
  createExercise,
  deleteExercise,
  getTempo,
  logTempo,
  listRepertoire,
  createRepertoire,
  updateRepertoire,
  deleteRepertoire,
  logSession,
  getCoach,
  sendCoachTurn,
  listMetrics,
  createMetric,
  deleteMetric,
  getInsightsSummary,
  getInsightsCharts,
  getSundayReport,
  listRestDays,
  addRestDay,
  removeRestDay,
  listApplications,
  createApplication,
  updateApplication,
  deleteApplication,
  getAiUsage,
  createConversation,
  listConversations,
  getConversation,
  updateConversation,
  deleteConversation,
  streamChat,
} from "./api";
import {
  PROPOSAL_ID,
  SESSION_ID,
  activityDayJson,
  callsTo,
  listenForTasksChanged,
  stubFetch,
  cardsProposalJson,
  interviewDetailJson,
  json,
  mockMessageJson,
  mockSessionJson,
  planJson,
  never,
  problem,
  requestOf,
  scorecardProposalJson,
  sessionBody,
  taskJson,
  todayJson,
  trackJson,
  turnResponseJson,
  EXERCISE_ID,
  SONG_ID,
  PLAN_PROPOSAL_ID,
  coachMessageJson,
  coachThreadJson,
  coachTurnJson,
  exerciseJson,
  planProposalJson,
  practiceSessionJson,
  repertoireJson,
  tempoDetailJson,
  tempoLogJson,
  METRIC_ID,
  metricJson,
  insightJson,
  insightsChartsJson,
  insightsSummaryJson,
  sundayReportJson,
  APPLICATION_ID,
  applicationJson,
  aiUsageJson,
  CONVERSATION_ID,
  chatMessageJson,
  chatThreadJson,
  conversationJson,
  sseChunk,
  sseResponse,
} from "./fetch-stub.fixture";
import { API_CACHE_NAME } from "./sw-routes";

const input: TrackCreate = { name: "Rust", template: "skill", color: "ember" };
const TRACK_ID = "11111111-1111-4111-8111-111111111111";
const trackUpdate: TrackUpdate = { name: "Algorithms", color: "violet" };
const TASK_ID = "44444444-4444-4444-8444-444444444444";
const taskInput: TaskCreate = { trackId: "11111111-1111-4111-8111-111111111111", plannedDate: "2026-11-30", minutes: 30, title: "Active recall" };

const CARD_ID = "88888888-8888-4888-8888-888888888888";
const GAP_ID = "99999999-9999-4999-8999-999999999999";
const cardInput = { topic: "Graphs", front: "When is BFS optimal?", back: "Unweighted shortest paths" };
const gapInput = { topic: "Union find", note: "Forgot path compression" };

const applicationInput = { company: "Stripe", role: "Backend engineer" };

const metricInput = { label: "Deep work", type: "duration" as const, unit: "minutes" };

const exerciseInput = { name: "Spider walk", kind: "technique" as const, targetBpm: 120 };
const songInput = { title: "Blackbird", artist: "The Beatles" };

const respondWith = (response: Response | Error) => {
  const fetchMock = vi.fn(() => (response instanceof Error ? Promise.reject(response) : Promise.resolve(response)));
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("api client requests", () => {
  it.each([
    ["getSession", () => getSession(), "GET", "/api/auth/get-session", undefined],
    ["signIn", () => signIn("priya@example.com", "pw-123456"), "POST", "/api/auth/sign-in/email", { email: "priya@example.com", password: "pw-123456" }],
    ["verifyTotp", () => verifyTotp("123456"), "POST", "/api/auth/two-factor/verify-totp", { code: "123456" }],
    ["signUp", () => signUp("Priya", "priya@example.com", "pw-123456"), "POST", "/api/auth/sign-up/email", { name: "Priya", email: "priya@example.com", password: "pw-123456" }],
    ["signOut", () => signOut(), "POST", "/api/auth/sign-out", "any"],
    ["listTracks", () => listTracks(), "GET", "/api/tracks", undefined],
    ["createTrack", () => createTrack(input), "POST", "/api/tracks", input],
    ["updateTrack", () => updateTrack(TRACK_ID, trackUpdate), "PATCH", `/api/tracks/${TRACK_ID}`, trackUpdate],
    ["deleteTrack", () => deleteTrack(TRACK_ID), "DELETE", `/api/tracks/${TRACK_ID}`, undefined],
    ["listMetrics", () => listMetrics(TRACK_ID), "GET", `/api/tracks/${TRACK_ID}/metrics`, undefined],
    ["createMetric", () => createMetric(TRACK_ID, metricInput), "POST", `/api/tracks/${TRACK_ID}/metrics`, metricInput],
    ["deleteMetric", () => deleteMetric(TRACK_ID, METRIC_ID), "DELETE", `/api/tracks/${TRACK_ID}/metrics/${METRIC_ID}`, undefined],
    ["getToday", () => getToday(), "GET", "/api/today", undefined],
    ["getToday with a date", () => getToday("2026-12-01"), "GET", "/api/today?date=2026-12-01", undefined],
    ["getTasks", () => getTasks("2026-11-30", "2026-12-06"), "GET", "/api/tasks?from=2026-11-30&to=2026-12-06", undefined],
    ["createTask", () => createTask(taskInput), "POST", "/api/tasks", taskInput],
    ["completeTask", () => completeTask(TASK_ID), "POST", `/api/tasks/${TASK_ID}/complete`, undefined],
    ["uncompleteTask", () => uncompleteTask(TASK_ID), "POST", `/api/tasks/${TASK_ID}/uncomplete`, undefined],
    ["seedPlan", () => seedPlan(), "POST", "/api/plan/seed", undefined],
    ["getPlan", () => getPlan(), "GET", "/api/plan", undefined],
    ["reschedule", () => reschedule(), "POST", "/api/plan/reschedule", undefined],
    ["reschedule with a date", () => reschedule("2026-12-01"), "POST", "/api/plan/reschedule", { date: "2026-12-01" }],
    ["moveTask", () => moveTask(TASK_ID, { plannedDate: "2026-12-01" }), "PATCH", `/api/tasks/${TASK_ID}/move`, { plannedDate: "2026-12-01" }],
    ["moveTask with a position", () => moveTask(TASK_ID, { plannedDate: "2026-12-01", position: 2 }), "PATCH", `/api/tasks/${TASK_ID}/move`, { plannedDate: "2026-12-01", position: 2 }],
    ["getActivity", () => getActivity("2025-11-25", "2026-11-30"), "GET", "/api/activity?from=2025-11-25&to=2026-11-30", undefined],
    ["getActivityDay", () => getActivityDay("2026-11-30"), "GET", "/api/activity/2026-11-30", undefined],
    ["getDue", () => getDue("2026-12-01"), "GET", "/api/revision/due?date=2026-12-01", undefined],
    ["createCard", () => createCard(cardInput), "POST", "/api/cards", cardInput],
    ["reviewCard pass", () => reviewCard(CARD_ID, "pass"), "POST", `/api/cards/${CARD_ID}/review`, { grade: "pass" }],
    ["reviewCard miss", () => reviewCard(CARD_ID, "miss"), "POST", `/api/cards/${CARD_ID}/review`, { grade: "miss" }],
    ["listGaps", () => listGaps(), "GET", "/api/gaps", undefined],
    ["createGap", () => createGap(gapInput), "POST", "/api/gaps", gapInput],
    ["gapToCard", () => gapToCard(GAP_ID, { front: "Q", back: "A" }), "POST", `/api/gaps/${GAP_ID}/card`, { front: "Q", back: "A" }],
    ["startInterview", () => startInterview({ roundType: "dsa", week: 3 }), "POST", "/api/interviews", { roundType: "dsa", week: 3 }],
    ["listInterviews", () => listInterviews(), "GET", "/api/interviews", undefined],
    ["getInterview", () => getInterview(SESSION_ID), "GET", `/api/interviews/${SESSION_ID}`, undefined],
    ["sendTurn", () => sendTurn(SESSION_ID, "Use BFS"), "POST", `/api/interviews/${SESSION_ID}/turn`, { message: "Use BFS" }],
    ["askHint", () => askHint(SESSION_ID), "POST", `/api/interviews/${SESSION_ID}/hint`, undefined],
    ["finishInterview", () => finishInterview(SESSION_ID), "POST", `/api/interviews/${SESSION_ID}/finish`, undefined],
    ["approveProposal", () => approveProposal(PROPOSAL_ID), "POST", `/api/proposals/${PROPOSAL_ID}/approve`, undefined],
    ["rejectProposal", () => rejectProposal(PROPOSAL_ID), "POST", `/api/proposals/${PROPOSAL_ID}/reject`, undefined],
    ["listExercises", () => listExercises(), "GET", "/api/guitar/exercises", undefined],
    ["createExercise", () => createExercise(exerciseInput), "POST", "/api/guitar/exercises", exerciseInput],
    ["deleteExercise", () => deleteExercise(EXERCISE_ID), "DELETE", `/api/guitar/exercises/${EXERCISE_ID}`, undefined],
    ["getTempo", () => getTempo(EXERCISE_ID), "GET", `/api/guitar/exercises/${EXERCISE_ID}/tempo`, undefined],
    ["logTempo", () => logTempo(EXERCISE_ID, { bpm: 80, clean: true }), "POST", `/api/guitar/exercises/${EXERCISE_ID}/tempo`, { bpm: 80, clean: true }],
    ["listRepertoire", () => listRepertoire(), "GET", "/api/guitar/repertoire", undefined],
    ["createRepertoire", () => createRepertoire(songInput), "POST", "/api/guitar/repertoire", songInput],
    ["updateRepertoire", () => updateRepertoire(SONG_ID, { status: "polishing" }), "PATCH", `/api/guitar/repertoire/${SONG_ID}`, { status: "polishing" }],
    ["deleteRepertoire", () => deleteRepertoire(SONG_ID), "DELETE", `/api/guitar/repertoire/${SONG_ID}`, undefined],
    ["logSession", () => logSession({ minutes: 25 }), "POST", "/api/guitar/sessions", { minutes: 25 }],
    ["getCoach", () => getCoach("guitar_coach"), "GET", "/api/coach/guitar_coach", undefined],
    ["sendCoachTurn", () => sendCoachTurn("guitar_coach", "I am a beginner"), "POST", "/api/coach/guitar_coach/turn", { message: "I am a beginner" }],
    ["getInsightsSummary", () => getInsightsSummary(), "GET", "/api/insights/summary", undefined],
    ["getInsightsSummary with a date", () => getInsightsSummary("2026-11-30"), "GET", "/api/insights/summary?date=2026-11-30", undefined],
    ["getInsightsCharts", () => getInsightsCharts(), "GET", "/api/insights/charts", undefined],
    ["getInsightsCharts with a date", () => getInsightsCharts("2026-11-30"), "GET", "/api/insights/charts?date=2026-11-30", undefined],
    ["getSundayReport", () => getSundayReport(), "GET", "/api/insights/report", undefined],
    ["getSundayReport with a week", () => getSundayReport("2026-11-29"), "GET", "/api/insights/report?week=2026-11-29", undefined],
    ["listRestDays", () => listRestDays(), "GET", "/api/rest-days", undefined],
    ["addRestDay", () => addRestDay("2026-12-05"), "POST", "/api/rest-days", { date: "2026-12-05" }],
    ["removeRestDay", () => removeRestDay("2026-12-05"), "DELETE", "/api/rest-days/2026-12-05", undefined],
    ["listApplications", () => listApplications(), "GET", "/api/career/applications", undefined],
    ["createApplication", () => createApplication(applicationInput), "POST", "/api/career/applications", applicationInput],
    ["updateApplication", () => updateApplication(APPLICATION_ID, { stage: "interview", position: 0 }), "PATCH", `/api/career/applications/${APPLICATION_ID}`, { stage: "interview", position: 0 }],
    ["deleteApplication", () => deleteApplication(APPLICATION_ID), "DELETE", `/api/career/applications/${APPLICATION_ID}`, undefined],
    ["getAiUsage", () => getAiUsage(), "GET", "/api/ai/usage", undefined],
    ["getAiUsage with days", () => getAiUsage(30), "GET", "/api/ai/usage?days=30", undefined],
    ["getCoach for a new agent", () => getCoach("career_coach"), "GET", "/api/coach/career_coach", undefined],
    ["createConversation", () => createConversation(), "POST", "/api/chat", {}],
    ["createConversation with a title", () => createConversation("Rust"), "POST", "/api/chat", { title: "Rust" }],
    ["listConversations", () => listConversations(), "GET", "/api/chat", undefined],
    ["getConversation", () => getConversation(CONVERSATION_ID), "GET", `/api/chat/${CONVERSATION_ID}`, undefined],
    ["updateConversation", () => updateConversation(CONVERSATION_ID, { useMyData: true }), "PATCH", `/api/chat/${CONVERSATION_ID}`, { useMyData: true }],
    ["deleteConversation", () => deleteConversation(CONVERSATION_ID), "DELETE", `/api/chat/${CONVERSATION_ID}`, undefined],
    ["streamChat", () => streamChat(CONVERSATION_ID, "Hi", () => undefined), "POST", `/api/chat/${CONVERSATION_ID}/messages`, { text: "Hi" }],
  ] as const)("%s sends %s %s with cookies and JSON", async (_name, call, method, url, body) => {
    const fetchMock = respondWith(json(null));
    await Promise.resolve(call()).catch(() => undefined);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const request = requestOf(fetchMock.mock.calls[0] as unknown[]);
    expect(request).toMatchObject({ url, method, credentials: "include" });
    if (body === "any") return;
    expect(request.body).toEqual(body);
    if (body !== undefined) expect(request.contentType).toMatch(/^application\/json/);
  });
});

describe("signIn result mapping", () => {
  it.each([
    ["session", json({ token: "t", user: sessionBody.user }), { status: "ok" }],
    ["two-factor redirect", json({ twoFactorRedirect: true }), { status: "totp" }],
    ["wrong password", json({ code: "INVALID_EMAIL_OR_PASSWORD", message: "Invalid email or password" }, 401), { status: "error", message: "Incorrect email or password." }],
    ["unknown user", json({ code: "USER_NOT_FOUND", message: "User not found" }, 401), { status: "error", message: "Incorrect email or password." }],
    ["bad email", json({ code: "INVALID_EMAIL", message: "Invalid email" }, 400), { status: "error", message: "Incorrect email or password." }],
    ["rate limited", json({ message: "Too many requests" }, 429), { status: "error", message: expect.stringMatching(/too many/i) }],
    ["server error", problem(500, "Internal Server Error"), { status: "error", message: expect.stringMatching(/try again/i) }],
    ["network down", new TypeError("Failed to fetch"), { status: "error", message: expect.stringMatching(/connection/i) }],
  ])("%s", async (_label, response, expected) => {
    respondWith(response);
    await expect(signIn("priya@example.com", "pw-123456")).resolves.toEqual(expected);
  });
});

describe("verifyTotp result mapping", () => {
  it.each([
    ["accepted", json({ token: "t", user: sessionBody.user }), { status: "ok" }],
    ["wrong code", json({ code: "INVALID_CODE", message: "Invalid code" }, 401), { status: "error", message: expect.stringMatching(/code/i) }],
    ["rate limited", json({ message: "Too many requests" }, 429), { status: "error", message: expect.stringMatching(/too many/i) }],
    ["network down", new TypeError("Failed to fetch"), { status: "error", message: expect.stringMatching(/connection/i) }],
  ])("%s", async (_label, response, expected) => {
    respondWith(response);
    await expect(verifyTotp("123456")).resolves.toEqual(expected);
  });
});

describe("signUp result mapping", () => {
  it.each([
    ["created", json({ token: "t", user: sessionBody.user }), { status: "ok" }],
    ["email taken", json({ code: "USER_ALREADY_EXISTS", message: "User already exists" }, 422), { status: "error", message: expect.stringMatching(/.+/) }],
    ["weak password", json({ code: "PASSWORD_TOO_SHORT", message: "Password too short" }, 400), { status: "error", message: expect.stringMatching(/.+/) }],
    ["network down", new TypeError("Failed to fetch"), { status: "error", message: expect.stringMatching(/connection/i) }],
  ])("%s", async (_label, response, expected) => {
    respondWith(response);
    await expect(signUp("Priya", "priya@example.com", "pw-123456")).resolves.toEqual(expected);
  });
});

describe("getSession mapping", () => {
  it.each([
    ["signed in", json(sessionBody), expect.objectContaining({ user: expect.objectContaining({ id: "user-1", email: "priya@example.com" }) })],
    ["signed out", json(null), null],
    ["unauthorized", problem(401, "Unauthorized"), null],
  ])("%s", async (_label, response, expected) => {
    respondWith(response);
    await expect(getSession()).resolves.toEqual(expected);
  });

  it.each([
    ["a server error", () => problem(503, "Service Unavailable")],
    ["a network error", () => new TypeError("offline")],
  ])("rejects on %s instead of reporting signed out", async (_label, answer) => {
    respondWith(answer());
    await expect(getSession()).rejects.toBeDefined();
  });
});

describe("tracks and tasks mapping", () => {
  it.each([
    ["one track", json([trackJson()]), 1],
    ["no tracks", json([]), 0],
  ])("listTracks parses %s", async (_label, response, count) => {
    respondWith(response);
    const tracks = await listTracks();
    expect(tracks).toHaveLength(count);
    tracks.forEach((t) => expect(t.createdAt).toBeInstanceOf(Date));
  });

  it.each([
    ["createTrack", () => createTrack(input), json(trackJson({ name: "Rust", template: "skill", color: "ember" }), 201), { name: "Rust", template: "skill", color: "ember", parentId: null }],
    ["updateTrack", () => updateTrack(TRACK_ID, trackUpdate), json(trackJson({ name: "Algorithms", color: "violet", updatedAt: "2026-11-30T00:00:00.000Z" })), { id: TRACK_ID, name: "Algorithms", template: "course", color: "violet", parentId: null }],
  ])("%s returns the parsed Track", async (_label, call, response, expected) => {
    respondWith(response);
    const track = await call();
    expect(track).toMatchObject(expected);
    expect(track.createdAt).toBeInstanceOf(Date);
    expect(track.updatedAt).toBeInstanceOf(Date);
  });

  it.each([
    ["deleteTrack", () => deleteTrack(TRACK_ID)],
    ["deleteMetric", () => deleteMetric(TRACK_ID, METRIC_ID)],
    ["deleteApplication", () => deleteApplication(APPLICATION_ID)],
  ])("%s resolves with nothing on 204", async (_label, call) => {
    respondWith(new Response(null, { status: 204 }));
    await expect(call()).resolves.toBeUndefined();
  });

  it.each([
    ["listMetrics", () => listMetrics(TRACK_ID), json([metricJson(), metricJson({ id: "66666666-6666-4666-8666-666666666666", key: "lessons", label: "Lessons", type: "count", unit: null })]), [{ key: "time", label: "Time", type: "duration", unit: "minutes" }, { key: "lessons", label: "Lessons", type: "count", unit: null }]],
    ["createMetric", () => createMetric(TRACK_ID, metricInput), json(metricJson({ key: "deep-work", label: "Deep work" }), 201), { key: "deep-work", label: "Deep work", type: "duration", unit: "minutes", trackId: TRACK_ID }],
  ] as const)("%s returns parsed metric definitions", async (_label, call, response, expected) => {
    respondWith(response);
    expect(await call()).toMatchObject(expected);
  });

  it.each([
    ["listTracks signed out", () => listTracks(), problem(401, "Unauthorized"), 401, "Unauthorized"],
    ["listTracks server error", () => listTracks(), problem(500, "Internal Server Error"), 500, "Internal Server Error"],
    ["createTrack invalid body", () => createTrack(input), problem(400, "Bad Request"), 400, "Bad Request"],
    ["createTrack parent owned by another user", () => createTrack({ ...input, parentId: "22222222-2222-4222-8222-222222222222" }), problem(404, "Not Found"), 404, "Not Found"],
    ["updateTrack invalid body", () => updateTrack(TRACK_ID, trackUpdate), problem(400, "Bad Request"), 400, "Bad Request"],
    ["updateTrack of another user's track", () => updateTrack(TRACK_ID, trackUpdate), problem(404, "Not Found"), 404, "Not Found"],
    ["deleteTrack signed out", () => deleteTrack(TRACK_ID), problem(401, "Unauthorized"), 401, "Unauthorized"],
    ["deleteTrack of another user's track", () => deleteTrack(TRACK_ID), problem(404, "Not Found"), 404, "Not Found"],
    ["deleteTrack server error", () => deleteTrack(TRACK_ID), problem(500, "Internal Server Error"), 500, "Internal Server Error"],
    ["listMetrics of another user's track", () => listMetrics(TRACK_ID), problem(404, "Not Found"), 404, "Not Found"],
    ["createMetric duplicate key", () => createMetric(TRACK_ID, metricInput), problem(409, "Conflict"), 409, "Conflict"],
    ["createMetric invalid body", () => createMetric(TRACK_ID, metricInput), problem(400, "Bad Request"), 400, "Bad Request"],
    ["deleteMetric of another user's metric", () => deleteMetric(TRACK_ID, METRIC_ID), problem(404, "Not Found"), 404, "Not Found"],
    ["getToday signed out", () => getToday(), problem(401, "Unauthorized"), 401, "Unauthorized"],
    ["getToday bad date", () => getToday("2026-02-30"), problem(400, "Bad Request"), 400, "Bad Request"],
    ["createTask invalid body", () => createTask(taskInput), problem(400, "Bad Request"), 400, "Bad Request"],
    ["createTask on another user's track", () => createTask(taskInput), problem(404, "Not Found"), 404, "Not Found"],
    ["completeTask of another user's task", () => completeTask(TASK_ID), problem(404, "Not Found"), 404, "Not Found"],
    ["uncompleteTask server error", () => uncompleteTask(TASK_ID), problem(500, "Internal Server Error"), 500, "Internal Server Error"],
    ["getPlan before seeding", () => getPlan(), problem(404, "Not Found"), 404, "Not Found"],
    ["seedPlan signed out", () => seedPlan(), problem(401, "Unauthorized"), 401, "Unauthorized"],
    ["reschedule bad date", () => reschedule("2026-02-30"), problem(400, "Bad Request"), 400, "Bad Request"],
    ["moveTask onto a full day", () => moveTask(TASK_ID, { plannedDate: "2026-12-01" }), problem(409, "Day is full"), 409, "Day is full"],
    ["moveTask of another user's task", () => moveTask(TASK_ID, { plannedDate: "2026-12-01" }), problem(404, "Not Found"), 404, "Not Found"],
    ["getActivity range too long", () => getActivity("2020-01-01", "2026-11-30"), problem(400, "Bad Request"), 400, "Bad Request"],
    ["getActivityDay bad date", () => getActivityDay("2026-02-30"), problem(400, "Bad Request"), 400, "Bad Request"],
    ["startInterview over the daily AI limit", () => startInterview({ roundType: "dsa", week: 3 }), problem(429, "Daily AI limit reached"), 429, "Daily AI limit reached"],
    ["startInterview without AI configured", () => startInterview({ roundType: "dsa", week: 3 }), problem(503, "AI is not configured"), 503, "AI is not configured"],
    ["sendTurn on a completed session", () => sendTurn(SESSION_ID, "Hi"), problem(409, "Conflict"), 409, "Conflict"],
    ["sendTurn agents down", () => sendTurn(SESSION_ID, "Hi"), problem(502, "Bad Gateway"), 502, "Bad Gateway"],
    ["askHint over the daily AI limit", () => askHint(SESSION_ID), problem(429, "Daily AI limit reached"), 429, "Daily AI limit reached"],
    ["getInterview of another user's session", () => getInterview(SESSION_ID), problem(404, "Not Found"), 404, "Not Found"],
    ["approveProposal decided twice", () => approveProposal(PROPOSAL_ID), problem(409, "Conflict"), 409, "Conflict"],
    ["rejectProposal of another user's proposal", () => rejectProposal(PROPOSAL_ID), problem(404, "Not Found"), 404, "Not Found"],
    ["createExercise invalid body", () => createExercise(exerciseInput), problem(400, "Bad Request"), 400, "Bad Request"],
    ["getTempo of another user's exercise", () => getTempo(EXERCISE_ID), problem(404, "Not Found"), 404, "Not Found"],
    ["deleteExercise of another user's exercise", () => deleteExercise(EXERCISE_ID), problem(404, "Not Found"), 404, "Not Found"],
    ["logTempo invalid bpm", () => logTempo(EXERCISE_ID, { bpm: 400, clean: true }), problem(400, "Bad Request"), 400, "Bad Request"],
    ["updateRepertoire http tab url", () => updateRepertoire(SONG_ID, { tabUrl: "http://x.example.com" }), problem(400, "Bad Request"), 400, "Bad Request"],
    ["deleteRepertoire of another user's song", () => deleteRepertoire(SONG_ID), problem(404, "Not Found"), 404, "Not Found"],
    ["logSession signed out", () => logSession({ minutes: 25 }), problem(401, "Unauthorized"), 401, "Unauthorized"],
    ["getCoach unknown agent", () => getCoach("guitar_coach"), problem(404, "Not Found"), 404, "Not Found"],
    ["sendCoachTurn over the daily AI limit", () => sendCoachTurn("guitar_coach", "Hi"), problem(429, "Daily AI limit reached"), 429, "Daily AI limit reached"],
    ["createApplication invalid body", () => createApplication(applicationInput), problem(400, "Bad Request"), 400, "Bad Request"],
    ["updateApplication of another user's application", () => updateApplication(APPLICATION_ID, { stage: "offer" }), problem(404, "Not Found"), 404, "Not Found"],
    ["deleteApplication of another user's application", () => deleteApplication(APPLICATION_ID), problem(404, "Not Found"), 404, "Not Found"],
    ["getAiUsage days out of range", () => getAiUsage(91), problem(400, "Bad Request"), 400, "Bad Request"],
    ["getConversation of another user's conversation", () => getConversation(CONVERSATION_ID), problem(404, "Not Found"), 404, "Not Found"],
    ["updateConversation of another user's conversation", () => updateConversation(CONVERSATION_ID, { title: "x" }), problem(404, "Not Found"), 404, "Not Found"],
    ["deleteConversation of another user's conversation", () => deleteConversation(CONVERSATION_ID), problem(404, "Not Found"), 404, "Not Found"],
    ["streamChat over the daily AI limit", () => streamChat(CONVERSATION_ID, "Hi", () => undefined), problem(429, "Daily AI limit reached"), 429, "Daily AI limit reached"],
    ["streamChat without AI configured", () => streamChat(CONVERSATION_ID, "Hi", () => undefined), problem(503, "AI is not configured"), 503, "AI is not configured"],
    ["streamChat in another user's conversation", () => streamChat(CONVERSATION_ID, "Hi", () => undefined), problem(404, "Not Found"), 404, "Not Found"],
  ])("%s rejects with a typed ApiError", async (_label, call, response, status, title) => {
    respondWith(response);
    const error = await call().catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status, title });
  });

  it.each([
    ["listTracks", () => listTracks(), json([{ id: "nope" }])],
    ["updateTrack", () => updateTrack(TRACK_ID, trackUpdate), json({ id: TRACK_ID })],
    ["listMetrics", () => listMetrics(TRACK_ID), json([{ id: "nope" }])],
    ["createMetric", () => createMetric(TRACK_ID, metricInput), json({ ...metricJson(), type: "percent" })],
    ["listApplications", () => listApplications(), json([{ ...applicationJson(), stage: "ghosted" }])],
    ["getAiUsage", () => getAiUsage(30), json({ today: { requests: 0, tokens: 0 } })],
    ["listConversations", () => listConversations(), json([{ ...conversationJson(), useMyData: "no" }])],
    ["getConversation", () => getConversation(CONVERSATION_ID), json({ messages: [] })],
    ["createConversation", () => createConversation(), json({ id: "nope" }, 201)],
  ])("%s rejects a malformed payload", async (_label, call, response) => {
    respondWith(response);
    await expect(call()).rejects.toBeDefined();
  });
});

describe("tasks mapping", () => {
  it.each([
    ["getToday with tasks", () => getToday(), json(todayJson([taskJson(), taskJson({ id: "55555555-5555-4555-8555-555555555555", status: "done", completedAt: "2026-11-30T03:00:00.000Z" })]))],
    ["getToday empty", () => getToday(), json(todayJson([]))],
  ])("%s parses a TodayResponse", async (_label, call, response) => {
    respondWith(response);
    const today = await call();
    expect(today.date).toBe("2026-11-30");
    expect(today.totals.totalCount).toBe(today.tasks.length);
    today.tasks.forEach((t) => expect(t.createdAt).toBeInstanceOf(Date));
  });

  it.each([
    ["createTask", () => createTask(taskInput), json(taskJson(), 201), { status: "open", completedAt: null }],
    ["completeTask", () => completeTask(TASK_ID), json(taskJson({ status: "done", completedAt: "2026-11-30T03:00:00.000Z" })), { status: "done", completedAt: expect.any(Date) }],
    ["uncompleteTask", () => uncompleteTask(TASK_ID), json(taskJson()), { status: "open", completedAt: null }],
  ])("%s returns the parsed Task", async (_label, call, response, expected) => {
    respondWith(response);
    const task = await call();
    expect(task).toMatchObject({ id: TASK_ID, title: "Active recall", ...expected });
    expect(task?.createdAt).toBeInstanceOf(Date);
  });

  it.each([
    ["a week with tasks", { days: [{ date: "2026-11-30", tasks: [taskJson({ detail: "LLM fundamentals" })] }, { date: "2026-12-01", tasks: [] }] }],
    ["no days", { days: [] }],
  ])("getTasks parses %s", async (_label, body) => {
    respondWith(json(body));
    const view = await getTasks("2026-11-30", "2026-12-01");
    expect(view.days.map((d) => d.date)).toEqual(body.days.map((d) => d.date));
    view.days.flatMap((d) => d.tasks).forEach((t) => expect(t).toMatchObject({ detail: "LLM fundamentals", createdAt: expect.any(Date) }));
  });

  it.each([
    ["getToday", () => getToday(), json({ date: "2026-11-30", tasks: [{ id: "nope" }] })],
    ["getTasks", () => getTasks("2026-11-30", "2026-11-30"), json([{ date: "2026-11-30", tasks: [] }])],
    ["completeTask", () => completeTask(TASK_ID), json({ id: TASK_ID })],
  ])("%s rejects a malformed payload", async (_label, call, response) => {
    respondWith(response);
    await expect(call()).rejects.toBeDefined();
  });
});

describe("plan and activity mapping", () => {
  it.each([
    ["getPlan", () => getPlan(), json(planJson())],
    ["seedPlan created", () => seedPlan(), json(planJson(), 201)],
    ["seedPlan already seeded", () => seedPlan(), json(planJson())],
  ])("%s parses a PlanResponse", async (_label, call, response) => {
    respondWith(response);
    const plan = await call();
    expect(plan.phases).toHaveLength(4);
    expect(plan.weeks).toHaveLength(34);
    expect(plan.checkpoints).toHaveLength(4);
  });

  it.each([
    ["moved some", json({ moved: 3 }), 3],
    ["moved none", json({ moved: 0 }), 0],
  ])("reschedule returns the moved count: %s", async (_label, response, moved) => {
    respondWith(response);
    await expect(reschedule()).resolves.toEqual({ moved });
  });

  it("moveTask returns the parsed Task", async () => {
    respondWith(json(taskJson({ plannedDate: "2026-12-01", originalDate: "2026-11-30" })));
    const task = await moveTask(TASK_ID, { plannedDate: "2026-12-01" });
    expect(task).toMatchObject({ id: TASK_ID, plannedDate: "2026-12-01", originalDate: "2026-11-30" });
    expect(task.createdAt).toBeInstanceOf(Date);
  });

  it.each([
    ["two days", [activityDayJson("2026-11-29"), activityDayJson("2026-11-30", 45)]],
    ["no days", []],
  ])("getActivity parses %s", async (_label, days) => {
    respondWith(json(days));
    await expect(getActivity("2026-11-29", "2026-11-30")).resolves.toEqual(days);
  });

  it("getActivityDay parses the day and its tasks", async () => {
    respondWith(json({ day: activityDayJson("2026-11-30", 30), tasks: [taskJson({ status: "done", completedAt: "2026-11-30T03:00:00.000Z" })] }));
    const view = await getActivityDay("2026-11-30");
    expect(view.day).toEqual(activityDayJson("2026-11-30", 30));
    expect(view.tasks[0]!.completedAt).toBeInstanceOf(Date);
  });

  it.each([
    ["getPlan", () => getPlan(), json({ plan: { id: "nope" } })],
    ["reschedule", () => reschedule(), json({ moved: -1 })],
    ["moveTask", () => moveTask(TASK_ID, { plannedDate: "2026-12-01" }), json({ id: TASK_ID })],
    ["getActivity", () => getActivity("2026-11-29", "2026-11-30"), json([{ date: "2026-11-30" }])],
    ["getActivityDay", () => getActivityDay("2026-11-30"), json({ tasks: [] })],
  ])("%s rejects a malformed payload", async (_label, call, response) => {
    respondWith(response);
    await expect(call()).rejects.toBeDefined();
  });
});

describe("interview mapping", () => {
  const opening = mockMessageJson("model", "Explain BFS.");
  const cards = [{ front: "When is BFS optimal?", back: "Unweighted shortest paths" }];

  it.each([
    ["startInterview", () => startInterview({ roundType: "dsa", week: 3 }), json(interviewDetailJson([opening]), 201)],
    ["getInterview", () => getInterview(SESSION_ID), json(interviewDetailJson([opening], [cardsProposalJson(cards)]))],
  ])("%s parses an InterviewDetail", async (_label, call, response) => {
    respondWith(response);
    const detail = await call();
    expect(detail.session).toMatchObject({ id: SESSION_ID, roundType: "dsa", week: 3, status: "active" });
    expect(detail.session.createdAt).toBeInstanceOf(Date);
    expect(detail.messages.map((m) => [m.role, m.text])).toEqual([["model", "Explain BFS."]]);
  });

  it("listInterviews parses sessions", async () => {
    respondWith(json([mockSessionJson(), mockSessionJson({ status: "completed", completedAt: "2026-11-30T05:00:00.000Z" })]));
    const sessions = await listInterviews();
    expect(sessions.map((s) => s.status)).toEqual(["active", "completed"]);
    expect(sessions[1]!.completedAt).toBeInstanceOf(Date);
  });

  it.each([
    ["sendTurn", () => sendTurn(SESSION_ID, "Use BFS")],
    ["askHint", () => askHint(SESSION_ID)],
    ["finishInterview", () => finishInterview(SESSION_ID)],
  ])("%s parses a TurnResponse", async (_label, call) => {
    respondWith(json(turnResponseJson("Next question", [cardsProposalJson(cards)], 1)));
    const res = await call();
    expect(res.reply).toMatchObject({ role: "model", text: "Next question" });
    expect(res.proposals.map((p) => p.kind)).toEqual(["cards"]);
    expect(res.dropped).toBe(1);
  });

  it.each([
    ["approveProposal cards", () => approveProposal(PROPOSAL_ID), cardsProposalJson(cards, { status: "approved", decidedAt: "2026-11-30T05:00:00.000Z" }), "approved"],
    ["approveProposal scorecard", () => approveProposal(PROPOSAL_ID), scorecardProposalJson({ status: "approved", decidedAt: "2026-11-30T05:00:00.000Z" }), "approved"],
    ["rejectProposal", () => rejectProposal(PROPOSAL_ID), cardsProposalJson(cards, { status: "rejected", decidedAt: "2026-11-30T05:00:00.000Z" }), "rejected"],
  ])("%s returns the decided Proposal", async (_label, call, body, status) => {
    respondWith(json(body));
    const proposal = await call();
    expect(proposal).toMatchObject({ id: PROPOSAL_ID, status });
    expect(proposal.decidedAt).toBeInstanceOf(Date);
  });

  it.each([
    ["startInterview", () => startInterview({ roundType: "dsa", week: 3 }), json({ session: { id: "nope" } }, 201)],
    ["getInterview", () => getInterview(SESSION_ID), json({ session: mockSessionJson(), messages: [{ role: "system" }], proposals: [] })],
    ["listInterviews", () => listInterviews(), json([{ id: "nope" }])],
    ["sendTurn", () => sendTurn(SESSION_ID, "Hi"), json({ reply: "hi", proposals: [], dropped: 0 })],
    ["approveProposal", () => approveProposal(PROPOSAL_ID), json({ id: PROPOSAL_ID, status: "approved" })],
  ])("%s rejects a malformed payload", async (_label, call, response) => {
    respondWith(response);
    await expect(call()).rejects.toBeDefined();
  });
});

describe("guitar mapping", () => {
  it.each([
    ["listExercises", () => listExercises(), json([exerciseJson(), exerciseJson({ id: "11111111-1111-4111-8111-111111111111", name: "Alt picking", kind: "lead" })]), 2],
    ["listRepertoire", () => listRepertoire(), json([repertoireJson()]), 1],
  ])("%s parses the list", async (_label, call, response, count) => {
    respondWith(response);
    const items = await call();
    expect(items).toHaveLength(count);
    expect(items[0]!.createdAt).toBeInstanceOf(Date);
  });

  it("createExercise returns the parsed exercise", async () => {
    respondWith(json(exerciseJson(), 201));
    await expect(createExercise(exerciseInput)).resolves.toMatchObject({ id: EXERCISE_ID, ...exerciseInput });
  });

  it("getTempo parses logs, best and suggested", async () => {
    respondWith(json(tempoDetailJson(exerciseJson(), [tempoLogJson(80, true), tempoLogJson(85, false)], 80, 80)));
    const detail = await getTempo(EXERCISE_ID);
    expect(detail.logs.map((l) => [l.bpm, l.clean])).toEqual([[80, true], [85, false]]);
    expect({ best: detail.best, suggested: detail.suggested }).toEqual({ best: 80, suggested: 80 });
  });

  it("getTempo keeps null best and suggested", async () => {
    respondWith(json(tempoDetailJson()));
    await expect(getTempo(EXERCISE_ID)).resolves.toMatchObject({ logs: [], best: null, suggested: null });
  });

  it.each([
    ["logTempo", () => logTempo(EXERCISE_ID, { bpm: 80, clean: true }), json(tempoLogJson(80, true), 201), { bpm: 80, clean: true, loggedOn: "2026-11-30" }],
    ["createRepertoire", () => createRepertoire(songInput), json(repertoireJson(), 201), { title: "Blackbird", status: "learning", tabUrl: null }],
    ["updateRepertoire", () => updateRepertoire(SONG_ID, { status: "polishing" }), json(repertoireJson({ status: "polishing" })), { status: "polishing" }],
    ["logSession", () => logSession({ minutes: 25 }), json(practiceSessionJson(25), 201), { minutes: 25, note: "", loggedOn: "2026-11-30" }],
  ])("%s returns the parsed item", async (_label, call, response, expected) => {
    respondWith(response);
    await expect(call()).resolves.toMatchObject(expected);
  });

  it.each([
    ["deleteExercise", () => deleteExercise(EXERCISE_ID)],
    ["deleteRepertoire", () => deleteRepertoire(SONG_ID)],
  ])("%s resolves on 204", async (_label, call) => {
    respondWith(new Response(null, { status: 204 }));
    await expect(call()).resolves.toBeUndefined();
  });

  it("getCoach parses messages and plan proposals", async () => {
    respondWith(json(coachThreadJson([coachMessageJson("user", "Hi"), coachMessageJson("model", "Your level?")], [planProposalJson()])));
    const thread = await getCoach("guitar_coach");
    expect(thread.messages.map((m) => [m.role, m.text])).toEqual([["user", "Hi"], ["model", "Your level?"]]);
    expect(thread.proposals[0]).toMatchObject({ id: PLAN_PROPOSAL_ID, kind: "plan", agent: "guitar_coach" });
  });

  it("sendCoachTurn parses the reply, proposals and drops", async () => {
    respondWith(json(coachTurnJson("Here is a plan.", [planProposalJson()], 1)));
    const res = await sendCoachTurn("guitar_coach", "Plan please");
    expect(res.reply).toMatchObject({ role: "model", text: "Here is a plan.", agent: "guitar_coach" });
    expect(res.proposals.map((p) => p.kind)).toEqual(["plan"]);
    expect(res.dropped).toBe(1);
  });

  it.each([
    ["listExercises", () => listExercises(), json([{ id: "nope" }])],
    ["getTempo", () => getTempo(EXERCISE_ID), json({ exercise: exerciseJson(), logs: [] })],
    ["logTempo", () => logTempo(EXERCISE_ID, { bpm: 80, clean: true }), json({ bpm: "fast" }, 201)],
    ["listRepertoire", () => listRepertoire(), json([repertoireJson({ status: "mastered" })])],
    ["logSession", () => logSession({ minutes: 25 }), json({ minutes: 0 }, 201)],
    ["getCoach", () => getCoach("guitar_coach"), json({ messages: [{ role: "system" }], proposals: [] })],
    ["sendCoachTurn", () => sendCoachTurn("guitar_coach", "Hi"), json({ reply: "hi", proposals: [], dropped: 0 })],
  ])("%s rejects a malformed payload", async (_label, call, response) => {
    respondWith(response);
    await expect(call()).rejects.toBeDefined();
  });
});

describe("insights mapping", () => {
  it("getInsightsSummary parses forecast, streak, revision and insights", async () => {
    respondWith(json(insightsSummaryJson({ insights: [insightJson("cards_overdue", { overdue: 14 })] })));
    const summary = await getInsightsSummary("2026-11-30");
    expect(summary.forecast).toMatchObject({ finish: "2026-12-10", goal: "2027-07-25", daysAhead: 227 });
    expect(summary.streak).toMatchObject({ current: 4, longest: 9, freezes: 2, atRisk: false });
    expect(summary.revision.byTopic.map((t) => t.topic)).toEqual(["Graphs", "Heaps"]);
    expect(summary.insights).toEqual([{ type: "cards_overdue", severity: "warn", data: { overdue: 14 } }]);
  });

  it("getInsightsCharts parses every chart", async () => {
    respondWith(json(insightsChartsJson()));
    const charts = await getInsightsCharts("2026-11-30");
    expect(charts.planVsActual).toHaveLength(2);
    expect(charts.skillRadar.map((s) => s.criterion)).toEqual(["correctness", "problem_solving", "communication", "depth", "hint_handling"]);
    expect(charts.timePatterns.bestWindow).toEqual({ startHour: 6, endHour: 8 });
    expect(charts.constellation.filter((s) => s.mastered).map((s) => s.topic)).toEqual(["Graphs"]);
  });

  it.each([
    ["getSundayReport", () => getSundayReport("2026-11-29"), json(sundayReportJson()), { week: { start: "2026-11-23", end: "2026-11-29" }, doneMin: 105, bestBpm: 90 }],
    ["listRestDays", () => listRestDays(), json([{ date: "2026-12-05" }, { date: "2026-12-06" }]), [{ date: "2026-12-05" }, { date: "2026-12-06" }]],
    ["addRestDay on 201", () => addRestDay("2026-12-05"), json({ date: "2026-12-05" }, 201), { date: "2026-12-05" }],
    ["addRestDay on 200", () => addRestDay("2026-12-05"), json({ date: "2026-12-05" }), { date: "2026-12-05" }],
  ])("%s returns the parsed payload", async (_label, call, response, expected) => {
    respondWith(response);
    await expect(call()).resolves.toMatchObject(expected);
  });

  it("removeRestDay resolves on 204", async () => {
    respondWith(new Response(null, { status: 204 }));
    await expect(removeRestDay("2026-12-05")).resolves.toBeUndefined();
  });

  it.each([
    ["getInsightsSummary", () => getInsightsSummary(), json(insightsSummaryJson({ insights: [insightJson("on_fire", {})] }))],
    ["getInsightsCharts", () => getInsightsCharts(), json({ planVsActual: [] })],
    ["getSundayReport", () => getSundayReport(), json(sundayReportJson({ doneMin: -5 }))],
    ["listRestDays", () => listRestDays(), json([{ date: "nope" }])],
    ["addRestDay", () => addRestDay("2026-12-05"), json({ date: 5 }, 201)],
    ["getInsightsSummary on 401", () => getInsightsSummary(), problem(401, "Unauthorized")],
    ["removeRestDay on 404", () => removeRestDay("2026-12-05"), problem(404, "Not Found")],
  ])("%s rejects", async (_label, call, response) => {
    respondWith(response);
    await expect(call()).rejects.toBeDefined();
  });
});

describe("career and usage mapping", () => {
  it.each([
    ["listApplications", () => listApplications(), json([applicationJson({ stage: "applied" })])],
    ["createApplication", () => createApplication(applicationInput), json(applicationJson(), 201)],
    ["updateApplication", () => updateApplication(APPLICATION_ID, { stage: "offer" }), json(applicationJson({ stage: "offer" }))],
  ])("%s parses applications with Date timestamps", async (_label, call, response) => {
    respondWith(response);
    const result = await call();
    const apps = Array.isArray(result) ? result : [result];
    expect(apps).toHaveLength(1);
    expect(apps[0]!.createdAt).toBeInstanceOf(Date);
    expect(apps[0]!.company).toBe("Stripe");
  });

  it("getAiUsage parses today, byDay and byAgent", async () => {
    respondWith(json(aiUsageJson()));
    const usage = await getAiUsage(30);
    expect(usage.today).toEqual({ requests: 3, tokens: 265, limits: { requests: 40, tokens: 200000 } });
    expect(usage.byDay).toHaveLength(30);
    expect(usage.byAgent.map((a) => a.agent)).toEqual(["guitar_coach", "interviewer"]);
  });
});

describe("chat mapping", () => {
  it("getConversation parses the conversation and messages", async () => {
    const conversation = conversationJson({ id: CONVERSATION_ID, useMyData: true });
    respondWith(json(chatThreadJson(conversation, [chatMessageJson("user", "Hi"), chatMessageJson("model", "**Hello**")])));
    const thread = await getConversation(CONVERSATION_ID);
    expect(thread.conversation).toMatchObject({ id: CONVERSATION_ID, useMyData: true });
    expect(thread.messages.map((m) => [m.role, m.text])).toEqual([["user", "Hi"], ["model", "**Hello**"]]);
  });

  it("deleteConversation resolves on 204", async () => {
    respondWith(new Response(null, { status: 204 }));
    await expect(deleteConversation(CONVERSATION_ID)).resolves.toBeUndefined();
  });
  const DONE_ID = "dededede-dede-4ede-8ede-ffffffffffff";

  it.each([
    ["one chunk", [sseChunk("delta", { text: "Hel" }) + sseChunk("delta", { text: "lo" }) + sseChunk("done", { messageId: DONE_ID })]],
    ["events split across chunks", ["event: delta\ndata: {\"te", 'xt":"Hel"}\n\n' + sseChunk("delta", { text: "lo" }), sseChunk("done", { messageId: DONE_ID })]],
  ])("streamChat calls onDelta per delta and resolves the done payload for %s", async (_label, chunks) => {
    respondWith(sseResponse(...chunks));
    const deltas: string[] = [];
    await expect(streamChat(CONVERSATION_ID, "Hi", (text) => deltas.push(text))).resolves.toEqual({ messageId: DONE_ID, proposals: [] });
    expect(deltas).toEqual(["Hel", "lo"]);
  });

  it.each([
    ["an error event", sseResponse(sseChunk("delta", { text: "Hel" }), sseChunk("error", { title: "The assistant is unavailable" })), "The assistant is unavailable"],
    ["a stream that ends without done", sseResponse(sseChunk("delta", { text: "Hel" })), expect.any(String)],
  ])("streamChat rejects with an ApiError on %s", async (_label, response, title) => {
    respondWith(response);
    const error = await streamChat(CONVERSATION_ID, "Hi", () => undefined).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ title });
  });
});

describe("GET cache", () => {
  const WEEK = "/api/tasks?from=2026-11-30&to=2026-12-06";
  const routes = () =>
    stubFetch({
      "GET /api/today": () => json(todayJson([taskJson()])),
      [`GET ${WEEK}`]: () => json({ days: [{ date: "2026-11-30", tasks: [taskJson()] }] }),
      "GET /api/today?date=2026-12-01": () => json(todayJson([], "2026-12-01")),
      "GET /api/tracks": () => json([trackJson()]),
      "POST /api/tracks": () => json(trackJson(), 201),
      "GET /api/gaps": () => json([]),
      "POST /api/cards": () =>
        json(
          {
            id: "6f1c2b7e-3d4a-4b5c-8d9e-0a1b2c3d4e5f",
            topic: "BFS",
            front: "Queue or stack?",
            back: "Queue",
            step: 0,
            dueOn: "2026-12-01",
            pool: "active",
            source: "manual",
            resolveFromBlank: false,
            createdAt: "2026-11-30T04:00:00.000Z",
          },
          201,
        ),
      [`POST /api/tasks/${TASK_ID}/complete`]: () => json(taskJson({ status: "done", completedAt: "2026-11-30T03:00:00.000Z" })),
      [`PATCH /api/tasks/${TASK_ID}/move`]: () => json(taskJson({ plannedDate: "2026-12-01", originalDate: "2026-11-30" })),
      "POST /api/plan/seed": () => json(planJson(), 201),
      [`POST /api/proposals/${PROPOSAL_ID}/approve`]: () => json(cardsProposalJson([{ front: "Q", back: "A" }], { status: "approved", decidedAt: "2026-11-30T05:00:00.000Z" })),
      "GET /api/coach/guitar_coach": () => json(coachThreadJson()),
      "GET /api/revision/due": () => json({ date: "2026-11-30", due: [], cumulative: [], upcoming: [] }),
      [`GET /api/interviews/${SESSION_ID}`]: () => json(interviewDetailJson([])),
    });

  beforeEach(() => {
    clearApiCache();
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-11-30T04:00:00.000Z"));
  });

  afterEach(() => {
    vi.useRealTimers();
    clearApiCache();
  });

  it("serves the same GET path within 30 s from one fetch", async () => {
    const fetchMock = routes();
    const first = await getToday();
    vi.setSystemTime(new Date("2026-11-30T04:00:29.000Z"));
    const second = await getToday();
    expect(callsTo(fetchMock, "GET", "/api/today")).toHaveLength(1);
    expect(second).toEqual(first);
  });

  it("shares one in-flight fetch between concurrent callers", async () => {
    const fetchMock = routes();
    await Promise.all([getToday(), getToday(), getTasks("2026-11-30", "2026-12-06"), getTasks("2026-11-30", "2026-12-06")]);
    expect(callsTo(fetchMock, "GET", "/api/today")).toHaveLength(1);
    expect(callsTo(fetchMock, "GET", WEEK)).toHaveLength(1);
  });

  it("fetches again once 30 s have passed", async () => {
    const fetchMock = routes();
    await getToday();
    vi.setSystemTime(new Date("2026-11-30T04:00:30.001Z"));
    await getToday();
    expect(callsTo(fetchMock, "GET", "/api/today")).toHaveLength(2);
  });

  it("caches each path separately", async () => {
    const fetchMock = routes();
    await getToday();
    await getToday("2026-12-01");
    await getToday("2026-12-01");
    expect(callsTo(fetchMock, "GET", "/api/today")).toHaveLength(1);
    expect(callsTo(fetchMock, "GET", "/api/today?date=2026-12-01")).toHaveLength(1);
  });

  it.each([
    ["POST /tracks clears /tracks", () => createTrack(input), () => listTracks(), "/api/tracks", 2],
    ["POST /cards clears /tracks", () => createCard(cardInput), () => listTracks(), "/api/tracks", 2],
    ["POST /cards clears /gaps", () => createCard(cardInput), () => listGaps(), "/api/gaps", 2],
    ["completing a task clears /today", () => completeTask(TASK_ID), () => getToday(), "/api/today", 2],
    ["completing a task clears /tasks", () => completeTask(TASK_ID), () => getTasks("2026-11-30", "2026-12-06"), WEEK, 2],
    ["moving a task clears /today", () => moveTask(TASK_ID, { plannedDate: "2026-12-01" }), () => getToday(), "/api/today", 2],
    ["moving a task clears /today for another date", () => moveTask(TASK_ID, { plannedDate: "2026-12-01" }), () => getToday("2026-12-01"), "/api/today?date=2026-12-01", 2],
    ["moving a task clears /tasks", () => moveTask(TASK_ID, { plannedDate: "2026-12-01" }), () => getTasks("2026-11-30", "2026-12-06"), WEEK, 2],
    ["POST /plan/seed clears /tracks", () => seedPlan(), () => listTracks(), "/api/tracks", 2],
    ["approving a proposal clears /today", () => approveProposal(PROPOSAL_ID), () => getToday(), "/api/today", 2],
    ["approving a proposal clears /coach", () => approveProposal(PROPOSAL_ID), () => getCoach("guitar_coach"), "/api/coach/guitar_coach", 2],
    ["approving a proposal clears /revision/due", () => approveProposal(PROPOSAL_ID), () => getDue(), "/api/revision/due", 2],
    ["approving a proposal clears /interviews", () => approveProposal(PROPOSAL_ID), () => getInterview(SESSION_ID), `/api/interviews/${SESSION_ID}`, 2],
    ["completing a task clears /tracks", () => completeTask(TASK_ID), () => listTracks(), "/api/tracks", 2],
  ] as const)("%s", async (_label, mutate, read, url, fetches) => {
    const fetchMock = routes();
    await read();
    await mutate();
    await read();
    expect(callsTo(fetchMock, "GET", url)).toHaveLength(fetches);
  });

  it("clears /today and /tasks together after any write to either", async () => {
    const fetchMock = routes();
    await getToday();
    await getTasks("2026-11-30", "2026-12-06");
    await completeTask(TASK_ID);
    await getToday();
    await getTasks("2026-11-30", "2026-12-06");
    expect(callsTo(fetchMock, "GET", "/api/today")).toHaveLength(2);
    expect(callsTo(fetchMock, "GET", WEEK)).toHaveLength(2);
  });

  it.each([
    ["a problem response", () => Promise.resolve(problem(500, "Boom"))],
    ["a network error", () => Promise.reject(new TypeError("Failed to fetch"))],
  ])("does not cache %s", async (_label, failure) => {
    const fetchMock = vi.fn(failure).mockImplementationOnce(failure).mockImplementation(() => Promise.resolve(json(todayJson([]))));
    vi.stubGlobal("fetch", fetchMock);
    await expect(getToday()).rejects.toBeDefined();
    await expect(getToday()).resolves.toMatchObject({ date: "2026-11-30" });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("never caches non-GET requests", async () => {
    const fetchMock = routes();
    await completeTask(TASK_ID);
    await completeTask(TASK_ID);
    expect(callsTo(fetchMock, "POST", `/api/tasks/${TASK_ID}/complete`)).toHaveLength(2);
  });
});

const OTHER_TASK_ID = "55555555-5555-4555-8555-555555555555";
const QUEUE_KEY = "pgt-tick-queue";
const queued = () => JSON.parse(localStorage.getItem(QUEUE_KEY) ?? "[]") as unknown[];
const seedQueue = (items: unknown) => localStorage.setItem(QUEUE_KEY, typeof items === "string" ? items : JSON.stringify(items));
const offline = () => {
  throw new TypeError("Failed to fetch");
};
const tickUrl = (id: string, action: string) => `/api/tasks/${id}/${action}`;

describe("offline ticks", () => {
  beforeEach(() => localStorage.removeItem(QUEUE_KEY));
  afterEach(() => {
    localStorage.removeItem(QUEUE_KEY);
    vi.restoreAllMocks();
  });

  it.each([
    ["completeTask with the network down", () => completeTask(TASK_ID), "complete", false],
    ["uncompleteTask with the network down", () => uncompleteTask(TASK_ID), "uncomplete", false],
    ["completeTask while the browser is offline", () => completeTask(TASK_ID), "complete", true],
    ["uncompleteTask while the browser is offline", () => uncompleteTask(TASK_ID), "uncomplete", true],
  ] as const)("%s queues the tick and resolves null", async (_label, call, action, browserOffline) => {
    if (browserOffline) vi.spyOn(Navigator.prototype, "onLine", "get").mockReturnValue(false);
    const fetchMock = stubFetch({ [`POST ${tickUrl(TASK_ID, action)}`]: offline });
    await expect(call()).resolves.toBeNull();
    expect(queued()).toEqual([{ id: TASK_ID, action, at: expect.any(Number) }]);
    if (browserOffline) expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([
    ["another user's task", problem(404, "Not Found")],
    ["a server error", problem(500, "Internal Server Error")],
  ])("does not queue a tick the server refused for %s", async (_label, response) => {
    respondWith(response);
    await expect(completeTask(TASK_ID)).rejects.toBeInstanceOf(ApiError);
    expect(queued()).toEqual([]);
  });

  it("keeps only the latest action per task, in the order of the latest actions", async () => {
    stubFetch({
      [`POST ${tickUrl(TASK_ID, "complete")}`]: offline,
      [`POST ${tickUrl(TASK_ID, "uncomplete")}`]: offline,
      [`POST ${tickUrl(OTHER_TASK_ID, "complete")}`]: offline,
    });
    await completeTask(TASK_ID);
    await completeTask(OTHER_TASK_ID);
    await uncompleteTask(TASK_ID);
    expect(queued()).toEqual([
      { id: OTHER_TASK_ID, action: "complete", at: expect.any(Number) },
      { id: TASK_ID, action: "uncomplete", at: expect.any(Number) },
    ]);
  });

  const ok = () => json(taskJson());
  const statusOf = (status: number) => () => problem(status, "x");

  it.each([
    ["both succeed", ok, ok, [], 1],
    ["the first task is gone", statusOf(404), ok, [], 1],
    ["the first hits a server error", statusOf(500), ok, [], 1],
    ["the first hits a network error", offline, ok, [TASK_ID, OTHER_TASK_ID], 0],
    ["the second hits a network error", ok, offline, [OTHER_TASK_ID], 1],
  ] as const)("flushTickQueue when %s", async (_label, first, second, remaining, events) => {
    seedQueue([
      { id: TASK_ID, action: "complete", at: 1 },
      { id: OTHER_TASK_ID, action: "uncomplete", at: 2 },
    ]);
    const fetchMock = stubFetch({
      [`POST ${tickUrl(TASK_ID, "complete")}`]: first,
      [`POST ${tickUrl(OTHER_TASK_ID, "uncomplete")}`]: second,
    });
    const changed = listenForTasksChanged();
    const logs = (["log", "info", "warn", "error", "debug"] as const).map((level) => vi.spyOn(console, level).mockImplementation(() => undefined));
    await expect(flushTickQueue()).resolves.toBeUndefined();
    expect(queued().map((item) => (item as { id: string }).id)).toEqual(remaining);
    expect(changed).toHaveBeenCalledTimes(events);
    expect(fetchMock.mock.calls.map(requestOf).map((r) => `${r.method} ${r.url}`)[0]).toBe(`POST ${tickUrl(TASK_ID, "complete")}`);
    logs.forEach((spy) => expect(spy).not.toHaveBeenCalled());
  });

  it("flushTickQueue with nothing queued sends nothing and announces nothing", async () => {
    const fetchMock = stubFetch({});
    const changed = listenForTasksChanged();
    await flushTickQueue();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(changed).not.toHaveBeenCalled();
  });

  it.each([
    ["not JSON", "{oops"],
    ["not a list", { id: TASK_ID, action: "complete", at: 1 }],
    ["a path in place of an id", [{ id: "../auth/sign-out", action: "complete", at: 1 }]],
    ["an unknown action", [{ id: TASK_ID, action: "delete", at: 1 }]],
  ])("flushTickQueue ignores a stored queue that is %s", async (_label, stored) => {
    seedQueue(stored);
    const fetchMock = stubFetch({});
    await expect(flushTickQueue()).resolves.toBeUndefined();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("concurrent flushes send each queued tick once", async () => {
    seedQueue([{ id: TASK_ID, action: "complete", at: 1 }]);
    const fetchMock = stubFetch({ [`POST ${tickUrl(TASK_ID, "complete")}`]: ok });
    await Promise.all([flushTickQueue(), flushTickQueue()]);
    expect(callsTo(fetchMock, "POST", tickUrl(TASK_ID, "complete"))).toHaveLength(1);
  });

  it("startTickSync flushes on start and on every online event until stopped", async () => {
    seedQueue([{ id: TASK_ID, action: "complete", at: 1 }]);
    const fetchMock = stubFetch({
      [`POST ${tickUrl(TASK_ID, "complete")}`]: ok,
      [`POST ${tickUrl(OTHER_TASK_ID, "complete")}`]: ok,
      [`POST ${tickUrl(TASK_ID, "uncomplete")}`]: ok,
    });
    const stop = startTickSync();
    await vi.waitFor(() => expect(callsTo(fetchMock, "POST", tickUrl(TASK_ID, "complete"))).toHaveLength(1));
    seedQueue([{ id: OTHER_TASK_ID, action: "complete", at: 2 }]);
    window.dispatchEvent(new Event("online"));
    await vi.waitFor(() => expect(callsTo(fetchMock, "POST", tickUrl(OTHER_TASK_ID, "complete"))).toHaveLength(1));
    await vi.waitFor(() => expect(queued()).toEqual([]));
    stop();
    seedQueue([{ id: TASK_ID, action: "uncomplete", at: 3 }]);
    window.dispatchEvent(new Event("online"));
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(callsTo(fetchMock, "POST", tickUrl(TASK_ID, "uncomplete"))).toHaveLength(0);
  });
});

describe("signOut clears offline data", () => {
  afterEach(() => localStorage.removeItem(QUEUE_KEY));

  it.each([
    ["the server signs out", () => json({ success: true })],
    ["the network is down", offline],
  ])("deletes the API cache and the tick queue when %s", async (_label, answer) => {
    seedQueue([{ id: TASK_ID, action: "complete", at: 1 }]);
    const deleteCache = vi.fn(async () => true);
    vi.stubGlobal("caches", { delete: deleteCache });
    stubFetch({ "POST /api/auth/sign-out": answer });
    await signOut().catch(() => undefined);
    expect(deleteCache).toHaveBeenCalledWith(API_CACHE_NAME);
    expect(localStorage.getItem(QUEUE_KEY)).toBeNull();
  });

  it("still clears the tick queue where the Cache API is missing", async () => {
    seedQueue([{ id: TASK_ID, action: "complete", at: 1 }]);
    vi.stubGlobal("caches", undefined);
    stubFetch({ "POST /api/auth/sign-out": () => json({ success: true }) });
    await expect(signOut()).resolves.toBeUndefined();
    expect(localStorage.getItem(QUEUE_KEY)).toBeNull();
  });
});

describe("persisted reads", () => {
  const storedKey = (path: string) => `pgt-read:${path}`;
  const stored = { ...planJson(), plan: { ...planJson().plan, name: "Saved roadmap" } };

  it.each([
    ["the network is pending", never],
    ["the network is down", () => Promise.reject(new TypeError("offline"))],
  ])("shows the saved plan at once while %s", async (_label, answer) => {
    localStorage.setItem(storedKey("/plan"), JSON.stringify(stored));
    vi.stubGlobal("fetch", vi.fn(answer));
    expect((await getPlan()).plan.name).toBe("Saved roadmap");
  });

  it.each([
    ["changed data", { ...planJson(), plan: { ...planJson().plan, name: "Fresh roadmap" } }, 1, "Fresh roadmap"],
    ["the same data", stored, 0, "Saved roadmap"],
  ])("refreshes in the background and announces %s", async (_label, fresh, events, savedName) => {
    localStorage.setItem(storedKey("/plan"), JSON.stringify(stored));
    const listener = vi.fn();
    window.addEventListener(DATA_REFRESHED, listener);
    stubFetch({ "GET /api/plan": () => json(fresh) });
    localStorage.setItem(storedKey("/plan"), JSON.stringify(stored));
    await getPlan();
    await new Promise((resolve) => setTimeout(resolve, 10));
    window.removeEventListener(DATA_REFRESHED, listener);
    expect(listener).toHaveBeenCalledTimes(events);
    expect(JSON.parse(localStorage.getItem(storedKey("/plan")) ?? "{}").plan.name).toBe(savedName);
  });

  it.each([
    ["a persisted read", () => getPlan(), "GET /api/plan", "/plan", true],
    ["a dated persisted read", () => getToday("2026-12-01"), "GET /api/today?date=2026-12-01", "/today?date=2026-12-01", true],
    ["a private read", () => listConversations(), "GET /api/chat", "/chat", false],
  ] as const)("stores %s only when it is persisted", async (_label, call, route, path, kept) => {
    stubFetch({ [route]: () => json(route.includes("plan") ? planJson() : route.includes("today") ? todayJson([], "2026-12-01") : []) });
    await call();
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(localStorage.getItem(storedKey(path)) !== null).toBe(kept);
  });

  it.each([
    ["a successful write", async () => {
      stubFetch({ "POST /api/tasks": () => json(taskJson()) });
      await createTask(taskInput);
    }],
    ["clearing the cache", async () => clearApiCache()],
    ["signing out", async () => {
      stubFetch({ "POST /api/auth/sign-out": () => json({ success: true }) });
      await signOut();
    }],
    ["deleting the account", async () => {
      stubFetch({ "DELETE /api/account": () => new Response(null, { status: 204 }) });
      await deleteAccount("priya@example.com");
    }],
  ])("forgets saved reads after %s", async (_label, act) => {
    localStorage.setItem(storedKey("/plan"), JSON.stringify(stored));
    localStorage.setItem(SIGNED_IN_KEY, "1");
    await act();
    expect(localStorage.getItem(storedKey("/plan"))).toBeNull();
  });

  it.each([
    ["signing out", "POST /api/auth/sign-out", () => json({ success: true }), () => signOut()],
    ["deleting the account", "DELETE /api/account", () => new Response(null, { status: 204 }), () => deleteAccount("priya@example.com")],
  ] as const)("%s forgets the signed-in hint and ticked topics", async (_label, route, answer, act) => {
    localStorage.setItem(SIGNED_IN_KEY, "1");
    localStorage.setItem(TOPICS_DONE_KEY, JSON.stringify(["1:Graphs"]));
    stubFetch({ [route]: answer });
    await act();
    expect(localStorage.getItem(SIGNED_IN_KEY)).toBeNull();
    expect(localStorage.getItem(TOPICS_DONE_KEY)).toBeNull();
  });

  it.each([
    ["404", 404, null, 1],
    ["410", 410, null, 1],
    ["401", 401, "kept", 0],
    ["500", 500, "kept", 0],
  ] as const)("a %s answer for a saved read forgets it only when the resource is gone", async (_label, status, kept, events) => {
    const listener = vi.fn();
    stubFetch({ "GET /api/plan": () => problem(status, "x") });
    localStorage.setItem(storedKey("/plan"), JSON.stringify(stored));
    window.addEventListener(DATA_REFRESHED, listener);
    await getPlan().catch(() => undefined);
    await new Promise((resolve) => setTimeout(resolve, 10));
    window.removeEventListener(DATA_REFRESHED, listener);
    expect(localStorage.getItem(storedKey("/plan")) === null ? null : "kept").toBe(kept);
    expect(listener).toHaveBeenCalledTimes(events);
  });

  it.each([
    ["a chat message", "POST /api/chat", () => createConversation("Hi"), "kept"],
    ["a task", "POST /api/tasks", () => createTask(taskInput), null],
  ] as const)("writing %s keeps saved reads only when it cannot change them", async (_label, route, act, kept) => {
    stubFetch({ [route]: () => json(route.includes("chat") ? conversationJson() : taskJson(), 201) });
    localStorage.setItem(storedKey("/plan"), JSON.stringify(stored));
    await act();
    expect(localStorage.getItem(storedKey("/plan")) === null ? null : "kept").toBe(kept);
  });

  it("keeps at most 40 saved reads", async () => {
    stubFetch({ "GET /api/plan": () => json(planJson()) });
    for (let day = 1; day <= 45; day += 1) localStorage.setItem(storedKey(`/today?date=2026-10-${String(day).padStart(2, "0")}`), "{}");
    await getPlan();
    await new Promise((resolve) => setTimeout(resolve, 10));
    const keys = Object.keys(localStorage).filter((key) => key.startsWith("pgt-read:"));
    expect(keys.length).toBeLessThanOrEqual(40);
    expect(keys).toContain(storedKey("/plan"));
  });

  it("a read still in flight when you sign out is not saved afterwards", async () => {
    let answer: (response: Response) => void = () => undefined;
    stubFetch({
      "GET /api/plan": () => new Promise<Response>((resolve) => (answer = resolve)),
      "POST /api/auth/sign-out": () => json({ success: true }),
    });
    const pending = getPlan();
    await signOut();
    answer(json(planJson()));
    await pending;
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(Object.keys(localStorage).filter((key) => key.startsWith("pgt-read:"))).toEqual([]);
  });
});
