import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { eq, sql } from "drizzle-orm";
import { ChatDone, ChatThread, Conversation, DueResponse, InsightsSummary, PlanResponse, Proposal, Task, TodayResponse, Track } from "@pgt/contracts";
import { agentRuns } from "./db/schema";
import { createTestApp, expectProblem, type TestClient } from "./http-client.fixture";
import { AgentsCapError, AgentsUnavailableError, type AgentsClient } from "./modules/interview/index.js";

const MISSING_ID = "00000000-0000-4000-8000-000000000000";
const MODEL = "gemini-2.5-flash";

type StreamCall = { agentId: string; userId: string; sessionId: string; history: { role: string; text: string }[]; message: string };
type StreamEvent = { type: "delta"; text: string } | { type: "done"; text: string; proposals: unknown[]; usage: { tokensIn: number; tokensOut: number; model: string } };
type StreamStep = { events: StreamEvent[]; fail?: Error } | Error;

const done = (text: string, tokensIn = 10, tokensOut = 5): StreamEvent => ({ type: "done", text, proposals: [], usage: { tokensIn, tokensOut, model: MODEL } });
const streamOf = (...parts: string[]): StreamStep => ({ events: [...parts.map((text): StreamEvent => ({ type: "delta", text })), done(parts.join(""))] });

const fakeAgents = () => {
  const calls: StreamCall[] = [];
  const script: StreamStep[] = [];
  const agents = {
    turn: async () => {
      throw new Error("chat must stream");
    },
    stream: async function* (input: StreamCall) {
      calls.push(structuredClone(input));
      const step = script.shift() ?? streamOf("Chat ", String(calls.length));
      if (step instanceof Error) throw step;
      for (const event of step.events) yield event;
      if (step.fail) throw step.fail;
    },
  } as unknown as AgentsClient;
  return { agents, calls, script };
};

let clock: Date;
let fake: ReturnType<typeof fakeAgents>;
let ctx: Awaited<ReturnType<typeof createTestApp>>;
let owner: TestClient;
let other: TestClient;

const setup = async (aiLimits?: { requests: number; tokens: number }) => {
  fake = fakeAgents();
  ctx = await createTestApp({ now: () => clock, agents: fake.agents, ...(aiLimits ? { aiLimits } : {}) });
  owner = await ctx.signedUp("owner@example.com");
  other = await ctx.signedUp("other@example.com");
};

beforeEach(async () => {
  clock = new Date("2026-11-30T04:00:00.000Z");
  await setup();
});

afterEach(() => {
  vi.unstubAllEnvs();
});

const userIdOf = async (user: TestClient) => ((await (await user.send("GET", "/auth/get-session")).json()) as { user: { id: string } }).user.id;

const create = async (body: unknown = {}, user: TestClient = owner) => {
  const res = await user.send("POST", "/chat", body);
  expect(res.status).toBe(201);
  return Conversation.parse(await res.json());
};

const list = async (user: TestClient = owner) => {
  const res = await user.send("GET", "/chat");
  expect(res.status).toBe(200);
  return Conversation.array().parse(await res.json());
};

const threadOf = async (id: string, user: TestClient = owner) => {
  const res = await user.send("GET", `/chat/${id}`);
  expect(res.status).toBe(200);
  return ChatThread.parse(await res.json());
};

const lines = (thread: ChatThread) => thread.messages.map((m) => [m.role, m.text]);

const sseEvents = (body: string) =>
  body
    .split("\n\n")
    .map((block) => block.trim())
    .filter((block) => block && !block.startsWith(":"))
    .map((block) => {
      const fields = block.split("\n");
      const event = fields.find((f) => f.startsWith("event: "))?.slice(7);
      const data = JSON.parse(fields.find((f) => f.startsWith("data: "))!.slice(6)) as Record<string, unknown>;
      return { event, data };
    });

const send = async (id: string, text: string, user: TestClient = owner) => {
  const res = await user.send("POST", `/chat/${id}/messages`, { text });
  expect(res.status).toBe(200);
  expect(res.headers.get("content-type")).toContain("text/event-stream");
  return sseEvents(await res.text());
};

const chatMessageCount = async () => Number(((await ctx.db.execute(sql`select count(*)::int as n from chat_messages`)) as unknown as { rows: { n: number }[] }).rows[0]!.n);

describe("conversations CRUD", () => {
  it.each([
    ["no title", {}, "New chat"],
    ["a title", { title: "Rust plans" }, "Rust plans"],
    ["a padded title", { title: "  Rust  " }, "Rust"],
  ])("POST /chat with %s returns 201 with useMyData off", async (_label, body, title) => {
    const conversation = await create(body);
    expect(conversation).toMatchObject({ title, useMyData: false });
    expect(await threadOf(conversation.id)).toEqual({ conversation, messages: [], proposals: [] });
    expect(fake.calls).toEqual([]);
  });

  it.each([
    ["POST", "/chat", { title: "" }],
    ["POST", "/chat", { title: "a".repeat(121) }],
    ["POST", "/chat", "not json"],
  ])("%s %s with %j returns 400", async (method, path, body) => {
    await expectProblem(await owner.send(method, path, body), 400);
    expect(await list()).toEqual([]);
  });

  it("GET /chat lists only the caller's conversations, most recently updated first", async () => {
    const first = await create({ title: "First" });
    clock = new Date("2026-11-30T05:00:00.000Z");
    await create({ title: "Second" });
    await create({ title: "Theirs" }, other);
    expect((await list()).map((c) => c.title)).toEqual(["Second", "First"]);
    clock = new Date("2026-11-30T06:00:00.000Z");
    expect((await owner.send("PATCH", `/chat/${first.id}`, { title: "First renamed" })).status).toBe(200);
    expect((await list()).map((c) => c.title)).toEqual(["First renamed", "Second"]);
    expect((await list(other)).map((c) => c.title)).toEqual(["Theirs"]);
  });

  it.each([
    [{ title: "Renamed" }, { title: "Renamed", useMyData: false }],
    [{ useMyData: true }, { title: "New chat", useMyData: true }],
    [{ title: "Both", useMyData: true }, { title: "Both", useMyData: true }],
  ])("PATCH /chat/:id with %j updates the conversation", async (body, expected) => {
    const { id } = await create();
    const res = await owner.send("PATCH", `/chat/${id}`, body);
    expect(res.status).toBe(200);
    expect(Conversation.parse(await res.json())).toMatchObject(expected);
    expect((await threadOf(id)).conversation).toMatchObject(expected);
  });

  it.each([[{ title: " " }], [{ useMyData: "yes" }]])("PATCH /chat/:id with %j returns 400", async (body) => {
    const { id } = await create();
    await expectProblem(await owner.send("PATCH", `/chat/${id}`, body), 400);
  });

  it("DELETE /chat/:id returns 204 and removes the conversation with its messages", async () => {
    const { id } = await create();
    await send(id, "Hi");
    expect(await chatMessageCount()).toBe(2);
    const res = await owner.send("DELETE", `/chat/${id}`);
    expect(res.status).toBe(204);
    await expectProblem(await owner.send("GET", `/chat/${id}`), 404);
    expect(await list()).toEqual([]);
    expect(await chatMessageCount()).toBe(0);
  });

  it.each([
    ["GET", `/chat/${MISSING_ID}`, undefined],
    ["PATCH", `/chat/${MISSING_ID}`, { title: "x" }],
    ["DELETE", `/chat/${MISSING_ID}`, undefined],
    ["POST", `/chat/${MISSING_ID}/messages`, { text: "Hi" }],
  ])("%s %s returns 404 for a missing conversation", async (method, path, body) => {
    await expectProblem(await owner.send(method, path, body), 404);
    expect(fake.calls).toEqual([]);
  });
});

describe("POST /chat/:id/messages", () => {
  it("streams deltas then done, sends the chat agent the raw text and stores both messages", async () => {
    const { id } = await create();
    fake.script.push(streamOf("Hello", " there", "!"));
    const events = await send(id, "Hi");
    expect(events.map((e) => e.event)).toEqual(["delta", "delta", "delta", "done"]);
    expect(events.slice(0, 3).map((e) => e.data)).toEqual([{ text: "Hello" }, { text: " there" }, { text: "!" }]);
    const thread = await threadOf(id);
    expect(lines(thread)).toEqual([
      ["user", "Hi"],
      ["model", "Hello there!"],
    ]);
    expect(events[3]!.data).toEqual({ messageId: thread.messages[1]!.id, proposals: [] });
    expect(fake.calls).toEqual([{ agentId: "chat", userId: await userIdOf(owner), sessionId: id, message: "Hi", history: [] }]);
  });

  it("sends previous messages as history, oldest first, and keeps conversations separate", async () => {
    const a = await create();
    const b = await create();
    await send(a.id, "First");
    await send(b.id, "Elsewhere");
    await send(a.id, "Second");
    expect(fake.calls[1]!.history).toEqual([]);
    expect(fake.calls[2]!.history).toEqual([
      { role: "user", text: "First" },
      { role: "model", text: "Chat 1" },
    ]);
  });

  it("sends only the last 30 messages as history", async () => {
    await setup({ requests: 100, tokens: 1_000_000 });
    const { id } = await create();
    for (let i = 1; i <= 17; i += 1) await send(id, `Message ${i}`);
    const history = fake.calls[16]!.history;
    expect(history).toHaveLength(30);
    expect(history[0]).toEqual({ role: "user", text: "Message 2" });
    expect(history[29]).toEqual({ role: "model", text: "Chat 16" });
  });

  it("trims the text before sending and storing it", async () => {
    const { id } = await create();
    await send(id, "  Hi \n");
    expect(fake.calls[0]!.message).toBe("Hi");
    expect(lines(await threadOf(id))[0]).toEqual(["user", "Hi"]);
  });

  it.each([[{ text: "" }], [{ text: "   " }], [{ text: "a".repeat(4001) }], [{}], [{ message: "Hi" }]])("%j returns 400 and calls no agent", async (body) => {
    const { id } = await create();
    await expectProblem(await owner.send("POST", `/chat/${id}/messages`, body), 400);
    expect(fake.calls).toEqual([]);
    expect(await chatMessageCount()).toBe(0);
  });

  it("writes one ok agent_runs row tagged chat with the done usage", async () => {
    const { id } = await create();
    fake.script.push({ events: [{ type: "delta", text: "Hi" }, done("Hi", 120, 45)] });
    await send(id, "Hello");
    const runs = await ctx.db.select().from(agentRuns);
    expect(runs).toHaveLength(1);
    expect(runs[0]).toMatchObject({ userId: await userIdOf(owner), agent: "chat", tokensIn: 120, tokensOut: 45, model: MODEL, status: "ok" });
  });
});

describe("chat failures, caps and configuration", () => {
  const capped = { status: 429, title: "Daily AI limit reached" };

  it("after the request cap returns plain 429 problem+json and calls no agent", async () => {
    await setup({ requests: 1, tokens: 1_000_000 });
    const { id } = await create();
    await send(id, "First");
    const res = await owner.send("POST", `/chat/${id}/messages`, { text: "Again" });
    expect(await expectProblem(res, 429)).toMatchObject(capped);
    expect(fake.calls).toHaveLength(1);
    expect(lines(await threadOf(id))).toHaveLength(2);
  });

  it("an AgentsCapError before the first event returns plain 429 problem+json", async () => {
    const { id } = await create();
    fake.script.push(new AgentsCapError("daily AI cap reached"));
    expect(await expectProblem(await owner.send("POST", `/chat/${id}/messages`, { text: "Hi" }), 429)).toMatchObject(capped);
  });

  it("a mid-stream failure emits an error event, no done, stores neither message so a retry does not repeat it, and records an error run", async () => {
    const { id } = await create();
    fake.script.push({ events: [{ type: "delta", text: "Partial" }], fail: new AgentsUnavailableError("down") });
    const events = await send(id, "Hi");
    expect(events.map((e) => e.event)).toEqual(["delta", "error"]);
    expect(events[1]!.data).toMatchObject({ title: expect.any(String) });
    expect(JSON.stringify(events)).not.toContain("down");
    expect(lines(await threadOf(id))).toEqual([]);
    fake.script.push({ events: [{ type: "delta", text: "Hello" }, done("Hello", 10, 5)] });
    await send(id, "Hi");
    expect(lines(await threadOf(id))).toEqual([
      ["user", "Hi"],
      ["model", "Hello"],
    ]);
    const runs = await ctx.db.select().from(agentRuns).where(eq(agentRuns.status, "error"));
    expect(runs.map((r) => r.agent)).toEqual(["chat"]);
  });

  describe("with no agents client and no AGENTS_URL or INTERNAL_TOKEN", () => {
    beforeEach(async () => {
      vi.stubEnv("AGENTS_URL", undefined);
      vi.stubEnv("INTERNAL_TOKEN", undefined);
      ctx = await createTestApp({ now: () => clock });
      owner = await ctx.signedUp("owner@example.com");
    });

    it("sending returns 503 while conversation CRUD still works", async () => {
      const { id } = await create();
      expect(await expectProblem(await owner.send("POST", `/chat/${id}/messages`, { text: "Hi" }), 503)).toMatchObject({ title: "AI is not configured" });
      expect((await threadOf(id)).messages).toEqual([]);
    });
  });
});

const addTask = async (title: string, user: TestClient) => {
  const created = await user.send("POST", "/tracks", { name: `${title} track`, template: "course", color: "azure" });
  const trackId = Track.parse(await created.json()).id;
  const res = await user.send("POST", "/tasks", { trackId, plannedDate: "2026-11-30", minutes: 30, title });
  expect(res.status).toBe(201);
  return Task.parse(await res.json());
};

const expectedContext = async (user: TestClient) => {
  const today = TodayResponse.parse(await (await user.send("GET", "/today?date=2026-11-30")).json());
  const due = DueResponse.parse(await (await user.send("GET", "/revision/due?date=2026-11-30")).json());
  const summary = InsightsSummary.parse(await (await user.send("GET", "/insights/summary?date=2026-11-30")).json());
  const tracks = Track.array().parse(await (await user.send("GET", "/tracks")).json());
  const planRes = await user.send("GET", "/plan");
  const plan = planRes.status === 200 ? PlanResponse.parse(await planRes.json()) : null;
  return {
    today: "2026-11-30",
    tasksToday: today.tasks.map(({ id, title, minutes, status }) => ({ id, title, minutes, status })),
    cardsDue: due.due.length,
    streak: summary.streak.current,
    forecast: summary.forecast,
    trackers: tracks.map(({ name, template }) => ({ name, template })),
    roadmap: plan && {
      name: plan.plan.name,
      startDate: plan.plan.startDate,
      phases: plan.phases.map(({ number, name, targets, checkpoint }) => ({ number, name, targets, checkpoint })),
      weeks: plan.weeks.map(({ weekNo, phaseNumber, topics }) => ({ week: weekNo, phase: phaseNumber, topics })),
    },
  };
};

const contextOf = (message: string, text: string) => {
  const match = /^<context>(.*)<\/context>\n([\s\S]*)$/s.exec(message);
  expect(match).not.toBeNull();
  expect(match![2]).toBe(text);
  return JSON.parse(match![1]!) as unknown;
};

describe("Use my data", () => {
  beforeEach(async () => {
    await addTask("Graphs", owner);
    await addTask("Secret other task", other);
    expect((await owner.send("POST", "/cards", { topic: "Graphs", front: "BFS?", back: "Layers" })).status).toBe(201);
  });

  it.each([
    ["off by default", undefined],
    ["switched off again", false],
  ])("%s sends the raw text", async (_label, useMyData) => {
    const { id } = await create();
    if (useMyData !== undefined) {
      await owner.send("PATCH", `/chat/${id}`, { useMyData: true });
      await owner.send("PATCH", `/chat/${id}`, { useMyData });
    }
    await send(id, "How am I doing?");
    expect(fake.calls[0]!.message).toBe("How am I doing?");
  });

  it("when on, prefixes the caller's context block but stores and replays only the user text", async () => {
    const { id } = await create();
    expect((await owner.send("PATCH", `/chat/${id}`, { useMyData: true })).status).toBe(200);
    await send(id, "  How am I doing? ");
    expect(contextOf(fake.calls[0]!.message, "How am I doing?")).toEqual(await expectedContext(owner));
    expect(lines(await threadOf(id))[0]).toEqual(["user", "How am I doing?"]);
    await send(id, "And now?");
    expect(fake.calls[1]!.history[0]).toEqual({ role: "user", text: "How am I doing?" });
  });

  it("when on, includes the roadmap with phase and week numbers", async () => {
    expect((await owner.send("POST", "/plan/seed", { template: "blank", weeks: 2, startDate: "2026-11-30" })).status).toBe(201);
    const { id } = await create({ useMyData: true });
    await send(id, "Rename phase 1");
    const context = contextOf(fake.calls[0]!.message, "Rename phase 1");
    expect(context).toEqual(await expectedContext(owner));
    expect(context).toMatchObject({ roadmap: { phases: [{ number: 1, name: "Phase 1" }], weeks: [{ week: 1, phase: 1 }, { week: 2, phase: 1 }] } });
  });

  it("never includes another user's rows", async () => {
    const { id } = await create();
    await owner.send("PATCH", `/chat/${id}`, { useMyData: true });
    await send(id, "Hi");
    expect(fake.calls[0]!.message).toContain("Graphs");
    expect(fake.calls[0]!.message).not.toContain("Secret other task");
  });
});

type Actor = "anonymous" | "forged" | "other" | "owner";

const chatRoutes = [
  { route: "GET /chat/:id", method: "GET", path: (id: string) => `/chat/${id}`, body: undefined, owner: 200 },
  { route: "PATCH /chat/:id", method: "PATCH", path: (id: string) => `/chat/${id}`, body: { title: "Hijack", useMyData: true }, owner: 200 },
  { route: "DELETE /chat/:id", method: "DELETE", path: (id: string) => `/chat/${id}`, body: undefined, owner: 204 },
  { route: "POST /chat/:id/messages", method: "POST", path: (id: string) => `/chat/${id}/messages`, body: { text: "Hijack" }, owner: 200 },
  { route: "GET /chat", method: "GET", path: () => "/chat", body: undefined, owner: 200 },
  { route: "POST /chat", method: "POST", path: () => "/chat", body: {}, owner: 201 },
] as const;

describe("chat authz matrix", () => {
  it.each(
    chatRoutes.flatMap((row) =>
      (["anonymous", "forged", "other", "owner"] as Actor[]).map((actor) => ({
        ...row,
        actor,
        expected: actor === "anonymous" || actor === "forged" ? 401 : actor === "other" && row.path("x") !== "/chat" ? 404 : row.owner,
      })),
    ),
  )("$route as $actor returns $expected", async ({ method, path, body, actor, expected }) => {
    const { id } = await create({ title: "Mine" });
    await send(id, "Private");
    const before = await threadOf(id);
    const callsBefore = fake.calls.length;
    const caller = actor === "owner" ? owner : actor === "other" ? other : ctx.client();
    const forged = actor === "forged" ? { cookie: "better-auth.session_token=forged.value" } : {};
    const res = await caller.send(method, path(id), body, forged);
    if (expected >= 400) {
      await expectProblem(res, expected);
      expect(fake.calls).toHaveLength(callsBefore);
    } else expect(res.status).toBe(expected);
    if (actor !== "owner") {
      if (!res.bodyUsed) await res.text();
      expect(await threadOf(id)).toEqual(before);
      expect((await list()).map((c) => c.id)).toEqual([id]);
    }
    if (actor === "other" && expected === 200) expect(JSON.stringify(await (await other.send("GET", "/chat")).json())).not.toContain(id);
  });
});

const roadmapProposal = (ops: unknown[], summary = "Change the roadmap") => ({ tool: "propose_roadmap_changes", payload: { summary, ops } });

const proposalsStep = (text: string, proposals: unknown[]): StreamStep => ({
  events: [{ type: "delta", text }, { type: "done", text, proposals, usage: { tokensIn: 10, tokensOut: 5, model: MODEL } }],
});

const planOf = async (user: TestClient = owner) => PlanResponse.parse(await (await user.send("GET", "/plan")).json());

describe("assistant proposals", () => {
  beforeEach(async () => {
    expect((await owner.send("POST", "/plan/seed", { template: "blank", weeks: 2, startDate: "2026-11-30" })).status).toBe(201);
  });

  const proposeAndGet = async (raw: unknown[]) => {
    const { id } = await create({ useMyData: true });
    fake.script.push(proposalsStep("Here is the change. Approve it below.", raw));
    const events = await send(id, "Do it");
    const doneEvent = events.find((e) => e.event === "done");
    return { id, done: ChatDone.parse(doneEvent!.data) };
  };

  it("stores valid proposals from the assistant, returns them with done and lists them in the thread", async () => {
    const { id, done: finished } = await proposeAndGet([
      roadmapProposal([{ op: "update_phase", phase: 1, name: "Basics" }], "Rename phase 1"),
      { tool: "propose_application", payload: { company: "Acme", role: "SDE", stage: "applied" } },
      { tool: "propose_scorecard", payload: { scorecard: {} } },
      roadmapProposal([{ op: "drop_table" }]),
    ]);
    expect(finished.proposals.map((p) => [p.kind, p.agent, p.status])).toEqual([
      ["roadmap", "chat", "pending"],
      ["application", "chat", "pending"],
    ]);
    expect((await threadOf(id)).proposals).toEqual(finished.proposals);
  });

  it("keeps at most three proposals from one reply", async () => {
    const { done: finished } = await proposeAndGet(Array.from({ length: 5 }, (_, index) => roadmapProposal([{ op: "rename_plan", name: `Plan ${index}` }])));
    expect(finished.proposals).toHaveLength(3);
    const listed = Proposal.array().parse(await (await owner.send("GET", "/proposals?status=pending")).json());
    expect(listed).toHaveLength(3);
  });

  it("does not show one conversation's proposals in another or to another user", async () => {
    const { id } = await proposeAndGet([roadmapProposal([{ op: "add_week", topics: "Graphs" }])]);
    const second = await create();
    expect((await threadOf(second.id)).proposals).toEqual([]);
    await expectProblem(await other.send("GET", `/chat/${id}`), 404);
  });

  it.each([
    ["rename the plan", [{ op: "rename_plan", name: "Backend year" }], (plan: PlanResponse) => expect(plan.plan.name).toBe("Backend year")],
    ["move the start date", [{ op: "set_start_date", startDate: "2026-12-07" }], (plan: PlanResponse) => expect(plan.weeks.map((w) => w.startDate)).toEqual(["2026-12-07", "2026-12-14"])],
    [
      "update a phase",
      [{ op: "update_phase", phase: 1, name: "Basics", targets: "50 problems" }],
      (plan: PlanResponse) => expect(plan.phases[0]).toMatchObject({ name: "Basics", targets: "50 problems" }),
    ],
    ["add a phase", [{ op: "add_phase", name: "System design" }], (plan: PlanResponse) => expect(plan.phases.map((p) => p.name)).toEqual(["Phase 1", "System design"])],
    ["add a week", [{ op: "add_week", topics: "Graphs, BFS" }], (plan: PlanResponse) => expect(plan.weeks.map((w) => w.topics)).toEqual(["", "", "Graphs, BFS"])],
    ["update a week", [{ op: "update_week", week: 2, topics: "Heaps" }], (plan: PlanResponse) => expect(plan.weeks.map((w) => w.topics)).toEqual(["", "Heaps"])],
    ["delete a week", [{ op: "delete_week", week: 1 }], (plan: PlanResponse) => expect(plan.weeks.map((w) => w.weekNo)).toEqual([1])],
    [
      "deletes run last, highest number first, so numbers refer to the roadmap before the change",
      [
        { op: "delete_week", week: 1 },
        { op: "update_week", week: 2, topics: "Kept" },
        { op: "add_phase", name: "Second" },
        { op: "add_week", topics: "New in second", phase: 2 },
        { op: "delete_week", week: 2 },
      ],
      (plan: PlanResponse) => {
        expect(plan.weeks.map((w) => [w.weekNo, w.phaseNumber, w.topics])).toEqual([[1, 2, "New in second"]]);
        expect(plan.phases.map((p) => p.name)).toEqual(["Phase 1", "Second"]);
      },
    ],
  ] as const)("approving a roadmap proposal can %s", async (_label, ops, check) => {
    const { done: finished } = await proposeAndGet([roadmapProposal([...ops])]);
    const res = await owner.send("POST", `/proposals/${finished.proposals[0]!.id}/approve`);
    expect(res.status).toBe(200);
    expect(Proposal.parse(await res.json()).status).toBe("approved");
    check(await planOf());
  });

  it.each([
    ["a week that does not exist", [{ op: "update_week", week: 9, topics: "Nope" }]],
    ["a phase that does not exist", [{ op: "delete_phase", phase: 4 }]],
    ["a week added to a missing phase", [{ op: "add_week", topics: "Nope", phase: 3 }]],
    [
      "a week added to a phase that is not the last one",
      [
        { op: "add_phase", name: "Second" },
        { op: "add_week", topics: "Nope", phase: 1 },
      ],
    ],
  ])("approving a roadmap proposal that names %s returns 404, changes nothing and stays pending", async (_label, ops) => {
    const before = await planOf();
    const { done: finished } = await proposeAndGet([roadmapProposal(ops)]);
    await expectProblem(await owner.send("POST", `/proposals/${finished.proposals[0]!.id}/approve`), 404);
    expect(await planOf()).toEqual(before);
    const listed = Proposal.array().parse(await (await owner.send("GET", "/proposals?status=pending")).json());
    expect(listed.map((p) => p.id)).toContain(finished.proposals[0]!.id);
  });

  it("another user cannot approve the proposal", async () => {
    const { done: finished } = await proposeAndGet([roadmapProposal([{ op: "rename_plan", name: "Hijacked" }])]);
    await expectProblem(await other.send("POST", `/proposals/${finished.proposals[0]!.id}/approve`), 404);
    expect((await planOf()).plan.name).not.toBe("Hijacked");
  });

  it("rejecting a roadmap proposal changes nothing", async () => {
    const before = await planOf();
    const { done: finished } = await proposeAndGet([roadmapProposal([{ op: "rename_plan", name: "Nope" }])]);
    expect((await owner.send("POST", `/proposals/${finished.proposals[0]!.id}/reject`)).status).toBe(200);
    expect(await planOf()).toEqual(before);
  });
});
