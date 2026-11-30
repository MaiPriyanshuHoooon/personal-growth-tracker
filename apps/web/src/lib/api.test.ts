import { afterEach, describe, expect, it, vi } from "vitest";
import type { TaskCreate, TrackCreate, TrackUpdate } from "@pgt/contracts";
import {
  ApiError,
  completeTask,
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
} from "./api";
import {
  PROPOSAL_ID,
  SESSION_ID,
  activityDayJson,
  cardsProposalJson,
  interviewDetailJson,
  json,
  mockMessageJson,
  mockSessionJson,
  planJson,
  problem,
  requestOf,
  scorecardProposalJson,
  sessionBody,
  taskJson,
  todayJson,
  trackJson,
  turnResponseJson,
} from "./fetch-stub.fixture";

const input: TrackCreate = { name: "Rust", template: "skill", color: "ember" };
const TRACK_ID = "11111111-1111-4111-8111-111111111111";
const trackUpdate: TrackUpdate = { name: "Algorithms", color: "violet" };
const TASK_ID = "44444444-4444-4444-8444-444444444444";
const taskInput: TaskCreate = { trackId: "11111111-1111-4111-8111-111111111111", plannedDate: "2026-11-30", minutes: 30, title: "Active recall" };

const CARD_ID = "88888888-8888-4888-8888-888888888888";
const GAP_ID = "99999999-9999-4999-8999-999999999999";
const cardInput = { topic: "Graphs", front: "When is BFS optimal?", back: "Unweighted shortest paths" };
const gapInput = { topic: "Union find", note: "Forgot path compression" };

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
    ["getToday", () => getToday(), "GET", "/api/today", undefined],
    ["getToday with a date", () => getToday("2026-12-01"), "GET", "/api/today?date=2026-12-01", undefined],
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

  it("deleteTrack resolves with nothing on 204", async () => {
    respondWith(new Response(null, { status: 204 }));
    await expect(deleteTrack(TRACK_ID)).resolves.toBeUndefined();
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
  ])("%s rejects with a typed ApiError", async (_label, call, response, status, title) => {
    respondWith(response);
    const error = await call().catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status, title });
  });

  it.each([
    ["listTracks", () => listTracks(), json([{ id: "nope" }])],
    ["updateTrack", () => updateTrack(TRACK_ID, trackUpdate), json({ id: TRACK_ID })],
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
    expect(task.createdAt).toBeInstanceOf(Date);
  });

  it.each([
    ["getToday", () => getToday(), json({ date: "2026-11-30", tasks: [{ id: "nope" }] })],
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
