import { inspect } from "node:util";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { sql } from "drizzle-orm";
import { ActivityDayResponse, ActivityResponse, Task, TasksRangeResponse, TodayResponse, Track } from "@pgt/contracts";
import { plans } from "./db/schema";
import { createTestApp, expectProblem, type TestClient } from "./http-client.fixture";

const MISSING_ID = "00000000-0000-4000-8000-000000000000";
const DAY = "2026-11-30";

let clock: Date;
let ctx: Awaited<ReturnType<typeof createTestApp>>;
let owner: TestClient;
let other: TestClient;
let trackId: string;

beforeEach(async () => {
  clock = new Date("2026-11-30T04:00:00.000Z");
  ctx = await createTestApp({ now: () => clock });
  owner = await ctx.signedUp("owner@example.com");
  other = await ctx.signedUp("other@example.com");
  const res = await owner.send("POST", "/tracks", { name: "DSA", template: "course", color: "azure" });
  trackId = Track.parse(await res.json()).id;
});

const taskInput = (overrides: Record<string, unknown> = {}) => ({
  trackId,
  plannedDate: DAY,
  minutes: 30,
  title: "Active recall",
  ...overrides,
});

const createTask = async (overrides: Record<string, unknown> = {}) => {
  const res = await owner.send("POST", "/tasks", taskInput(overrides));
  expect(res.status).toBe(201);
  return Task.parse(await res.json());
};

const todayOf = async (user: TestClient, query = `?date=${DAY}`) => {
  const res = await user.send("GET", `/today${query}`);
  expect(res.status).toBe(200);
  expect(res.headers.get("content-type")).toContain("application/json");
  return TodayResponse.parse(await res.json());
};

describe("tasks routes: behaviour", () => {
  it("POST /tasks returns 201 with a Task matching the input", async () => {
    const res = await owner.send("POST", "/tasks", taskInput({ startLocal: "07:30" }));
    expect(res.status).toBe(201);
    expect(res.headers.get("content-type")).toContain("application/json");
    expect(Task.parse(await res.json())).toMatchObject({ ...taskInput(), startLocal: "07:30", status: "open", completedAt: null });
  });

  it("GET /today returns ordered tasks and totals for the date", async () => {
    await createTask({ title: "Untimed", minutes: 10 });
    await createTask({ title: "Nine", startLocal: "09:00", minutes: 45 });
    await createTask({ title: "Seven", startLocal: "07:00", minutes: 25 });
    await createTask({ title: "Tomorrow", plannedDate: "2026-12-01" });
    const today = await todayOf(owner);
    expect(today.date).toBe(DAY);
    expect(today.tasks.map((t) => t.title)).toEqual(["Seven", "Nine", "Untimed"]);
    expect(today.totals).toEqual({ plannedMinutes: 80, doneMinutes: 0, doneCount: 0, totalCount: 3 });
  });

  it.each([
    ["UTC morning", "2026-11-30T04:00:00.000Z", "2026-11-30"],
    ["one second before IST midnight", "2026-11-30T18:29:59.000Z", "2026-11-30"],
    ["IST midnight", "2026-11-30T18:30:00.000Z", "2026-12-01"],
  ])("GET /today without a date uses IST today: %s -> %s", async (_label, now, expected) => {
    clock = new Date(now);
    await createTask({ plannedDate: expected, title: "Due" });
    const today = await todayOf(owner, "");
    expect(today.date).toBe(expected);
    expect(today.tasks.map((t) => t.title)).toEqual(["Due"]);
  });

  it.each([["tomorrow"], ["2026-13-01"], ["2026-02-30"], ["30-11-2026"], [""]])(
    "GET /today?date=%s returns 400 problem+json",
    async (date) => {
      await expectProblem(await owner.send("GET", `/today?date=${date}`), 400);
    },
  );

  it.each([
    ["complete", "done", true],
    ["uncomplete", "open", false],
  ] as const)("POST /tasks/:id/%s is idempotent and returns the Task", async (action, status, hasCompletedAt) => {
    const task = await createTask();
    if (action === "uncomplete") await owner.send("POST", `/tasks/${task.id}/complete`);
    const send = () => owner.send("POST", `/tasks/${task.id}/${action}`);
    for (const res of [await send(), await send()]) {
      expect(res.status).toBe(200);
      const body = Task.parse(await res.json());
      expect(body).toMatchObject({ id: task.id, status });
      expect(body.completedAt !== null).toBe(hasCompletedAt);
    }
    expect((await todayOf(owner)).totals.doneCount).toBe(hasCompletedAt ? 1 : 0);
  });

  it("POST /tasks/:id/complete stamps completedAt from the clock and keeps it on repeat", async () => {
    const task = await createTask();
    const first = Task.parse(await (await owner.send("POST", `/tasks/${task.id}/complete`)).json());
    expect(first.completedAt).toEqual(clock);
    clock = new Date("2026-11-30T06:00:00.000Z");
    const second = Task.parse(await (await owner.send("POST", `/tasks/${task.id}/complete`)).json());
    expect(second.completedAt).toEqual(first.completedAt);
  });

  it("DELETE /tasks/:id returns 204 with no body and the task is gone", async () => {
    const task = await createTask();
    const res = await owner.send("DELETE", `/tasks/${task.id}`);
    expect(res.status).toBe(204);
    expect(await res.text()).toBe("");
    expect((await todayOf(owner)).tasks).toEqual([]);
    await expectProblem(await owner.send("DELETE", `/tasks/${task.id}`), 404);
  });

  it.each([
    ["POST", "complete", MISSING_ID],
    ["POST", "uncomplete", MISSING_ID],
    ["DELETE", "", MISSING_ID],
    ["PATCH", "move", MISSING_ID],
    ["POST", "complete", "not-a-uuid"],
    ["POST", "uncomplete", "not-a-uuid"],
    ["DELETE", "", "not-a-uuid"],
    ["PATCH", "move", "not-a-uuid"],
    ["PATCH", "", MISSING_ID],
    ["PATCH", "", "not-a-uuid"],
  ])("%s /tasks/:id/%s with %s returns 404 problem+json", async (method, action, id) => {
    const body = action === "move" ? { plannedDate: "2026-12-01" } : method === "PATCH" ? { title: "Renamed" } : undefined;
    await expectProblem(await owner.send(method, `/tasks/${id}${action ? `/${action}` : ""}`, body), 404);
  });

  it.each([
    ["minutes 0", taskInput({ minutes: 0 })],
    ["minutes 601", taskInput({ minutes: 601 })],
    ["empty title", taskInput({ title: "" })],
    ["title too long", taskInput({ title: "a".repeat(121) })],
    ["bad startLocal", taskInput({ startLocal: "7:30" })],
    ["bad plannedDate", taskInput({ plannedDate: "2026-02-30" })],
    ["bad trackId", taskInput({ trackId: "nope" })],
    ["missing fields", {}],
    ["a non-object body", [taskInput()]],
    ["malformed JSON", "{not json"],
  ])("POST /tasks with %s returns 400 problem+json and creates nothing", async (_label, body) => {
    await expectProblem(await owner.send("POST", "/tasks", body), 400);
    expect((await todayOf(owner)).tasks).toEqual([]);
  });

  it.each([
    ["another user's track", () => otherTrackId()],
    ["a missing track", async () => MISSING_ID],
  ])("POST /tasks on %s returns 404 problem+json and creates nothing", async (_label, resolveTrackId) => {
    const foreignTrackId = await resolveTrackId();
    await expectProblem(await owner.send("POST", "/tasks", taskInput({ trackId: foreignTrackId })), 404);
    expect((await todayOf(owner)).tasks).toEqual([]);
  });

  it("GET /today for another user never shows the owner's tasks", async () => {
    await createTask();
    expect(await todayOf(other)).toEqual({
      date: DAY,
      tasks: [],
      totals: { plannedMinutes: 0, doneMinutes: 0, doneCount: 0, totalCount: 0 },
    });
  });
});

const otherTrackId = async () => {
  const res = await other.send("POST", "/tracks", { name: "Other's", template: "blank", color: "ember" });
  return Track.parse(await res.json()).id;
};

const move = (user: TestClient, id: string, body: unknown) => user.send("PATCH", `/tasks/${id}/move`, body);

const titlesOn = async (date: string) => (await todayOf(owner, `?date=${date}`)).tasks.map((t) => t.title);

describe("PATCH /tasks/:id/move", () => {
  it("moves a task to another day, returns it and sets originalDate on the first move only", async () => {
    const task = await createTask({ plannedDate: "2026-12-01" });
    const res = await move(owner, task.id, { plannedDate: "2026-12-03" });
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("application/json");
    expect(Task.parse(await res.json())).toMatchObject({ id: task.id, plannedDate: "2026-12-03", originalDate: "2026-12-01" });
    const again = Task.parse(await (await move(owner, task.id, { plannedDate: "2026-12-04" })).json());
    expect(again).toMatchObject({ plannedDate: "2026-12-04", originalDate: "2026-12-01" });
    expect(await titlesOn("2026-12-01")).toEqual([]);
    expect(await titlesOn("2026-12-03")).toEqual([]);
    expect(await titlesOn("2026-12-04")).toEqual(["Active recall"]);
  });

  it("reordering within the same day keeps originalDate null", async () => {
    await createTask({ title: "First" });
    const second = await createTask({ title: "Second" });
    const res = await move(owner, second.id, { plannedDate: DAY, position: 0 });
    expect(res.status).toBe(200);
    expect(Task.parse(await res.json())).toMatchObject({ plannedDate: DAY, originalDate: null });
    expect(await titlesOn(DAY)).toEqual(["Second", "First"]);
  });

  it.each([
    ["without a position appends to the end", undefined, ["X", "Y", "Z"]],
    ["at position 0 goes first", 0, ["Z", "X", "Y"]],
    ["at position 1 goes in the middle", 1, ["X", "Z", "Y"]],
    ["past the end goes last", 9, ["X", "Y", "Z"]],
  ])("moving onto a day %s", async (_label, position, expected) => {
    await createTask({ title: "X", minutes: 10 });
    await createTask({ title: "Y", minutes: 10 });
    const z = await createTask({ title: "Z", minutes: 10, plannedDate: "2026-12-01" });
    const res = await move(owner, z.id, position === undefined ? { plannedDate: DAY } : { plannedDate: DAY, position });
    expect(res.status).toBe(200);
    expect(await titlesOn(DAY)).toEqual(expected);
  });

  it.each([
    ["fits exactly at capacity", 90, 30, false, 200],
    ["one minute over capacity", 90, 31, false, 409],
    ["a done task still uses capacity", 90, 31, true, 409],
    ["an oversize task alone on an empty day", 0, 200, false, 200],
    ["an oversize task onto a busy day", 10, 200, false, 409],
  ])("without a plan the default 120 min capacity applies: %s", async (_label, occupied, minutes, occupiedDone, expected) => {
    if (occupied) {
      const existing = await createTask({ title: "Existing", minutes: occupied });
      if (occupiedDone) await owner.send("POST", `/tasks/${existing.id}/complete`);
    }
    const task = await createTask({ title: "Mover", minutes, plannedDate: "2026-12-01" });
    const res = await move(owner, task.id, { plannedDate: DAY });
    if (expected === 409) {
      const body = await expectProblem(res, 409);
      expect(body.title).toBe("Day is full");
      expect(await titlesOn("2026-12-01")).toEqual(["Mover"]);
      expect(await titlesOn(DAY)).not.toContain("Mover");
    } else {
      expect(res.status).toBe(200);
      expect(await titlesOn(DAY)).toContain("Mover");
    }
  });

  it.each([
    ["Google Skills (30 min) fits a raised 150 min capacity", "Google Skills", 200],
    ["AI course (75 min) does not", "AI course", 409],
  ])("uses the plan's daily capacity: %s", async (_label, title, expected) => {
    expect((await owner.send("POST", "/plan/seed")).status).toBe(201);
    await ctx.db.update(plans).set({ dailyCapacityMin: 150 });
    const source = (await todayOf(owner, "?date=2026-12-01")).tasks.find((t) => t.title === title)!;
    const res = await move(owner, source.id, { plannedDate: DAY });
    if (expected === 409) expect((await expectProblem(res, 409)).title).toBe("Day is full");
    else expect(res.status).toBe(200);
  });

  it("another user's full day does not count against the owner's capacity", async () => {
    const othersTrack = await otherTrackId();
    const res = await other.send("POST", "/tasks", { trackId: othersTrack, plannedDate: DAY, minutes: 120, title: "Other's day" });
    expect(res.status).toBe(201);
    const task = await createTask({ title: "Mover", minutes: 60, plannedDate: "2026-12-01" });
    expect((await move(owner, task.id, { plannedDate: DAY })).status).toBe(200);
  });

  it("another user cannot move the owner's task and gets 404", async () => {
    const task = await createTask({ plannedDate: "2026-12-01" });
    await expectProblem(await move(other, task.id, { plannedDate: DAY }), 404);
    expect(await titlesOn("2026-12-01")).toEqual(["Active recall"]);
  });

  it.each([
    ["no plannedDate", { position: 0 }],
    ["a bad plannedDate", { plannedDate: "2026-02-30" }],
    ["a negative position", { plannedDate: DAY, position: -1 }],
    ["a fractional position", { plannedDate: DAY, position: 1.5 }],
    ["a non-object body", ["2026-12-01"]],
    ["malformed JSON", "{not json"],
    ["no body", undefined],
  ])("with %s returns 400 problem+json and moves nothing", async (_label, body) => {
    const task = await createTask({ plannedDate: "2026-12-01" });
    await expectProblem(await move(owner, task.id, body), 400);
    expect(await titlesOn("2026-12-01")).toEqual(["Active recall"]);
  });
});

const completeAt = async (id: string, instant: string) => {
  clock = new Date(instant);
  const res = await owner.send("POST", `/tasks/${id}/complete`);
  expect(res.status).toBe(200);
};

const activity = async (user: TestClient, from: string, to: string) => {
  const res = await user.send("GET", `/activity?from=${from}&to=${to}`);
  expect(res.status).toBe(200);
  expect(res.headers.get("content-type")).toContain("application/json");
  return ActivityResponse.parse(await res.json());
};

const activityDay = async (user: TestClient, date: string) => {
  const res = await user.send("GET", `/activity/${date}`);
  expect(res.status).toBe(200);
  return ActivityDayResponse.parse(await res.json());
};

const seedActivity = async () => {
  const t1 = await createTask({ title: "T1", minutes: 30 });
  await createTask({ title: "T2", minutes: 45 });
  const t3 = await createTask({ title: "T3", minutes: 60, plannedDate: "2026-12-01" });
  const t4 = await createTask({ title: "T4", minutes: 20, plannedDate: "2026-12-01" });
  const t5 = await createTask({ title: "T5", minutes: 15, plannedDate: "2026-12-02" });
  await completeAt(t1.id, "2026-11-30T04:00:00.000Z");
  await completeAt(t3.id, "2026-11-30T19:00:00.000Z");
  await completeAt(t4.id, "2026-12-01T18:29:59.000Z");
  await completeAt(t5.id, "2026-12-02T18:30:00.000Z");
};

const zero = (date: string) => ({ date, doneMinutes: 0, doneCount: 0, plannedMinutes: 0 });

describe("GET /activity", () => {
  it("returns one entry per day in range, zero days included, done by IST completion day and planned by planned day", async () => {
    await seedActivity();
    expect(await activity(owner, "2026-11-29", "2026-12-04")).toEqual([
      zero("2026-11-29"),
      { date: "2026-11-30", doneMinutes: 30, doneCount: 1, plannedMinutes: 75 },
      { date: "2026-12-01", doneMinutes: 80, doneCount: 2, plannedMinutes: 80 },
      { date: "2026-12-02", doneMinutes: 0, doneCount: 0, plannedMinutes: 15 },
      { date: "2026-12-03", doneMinutes: 15, doneCount: 1, plannedMinutes: 0 },
      zero("2026-12-04"),
    ]);
  });

  it.each([
    ["a single day", "2026-11-30", "2026-11-30", 1],
    ["a week", "2026-11-30", "2026-12-06", 7],
    ["a leap February", "2028-02-01", "2028-02-29", 29],
    ["a year", "2025-12-01", "2026-11-30", 365],
    ["exactly 400 days", "2026-01-01", "2027-02-04", 400],
  ])("covers %s from %s to %s in %i ordered days", async (_label, from, to, length) => {
    const days = await activity(owner, from, to);
    expect(days).toHaveLength(length);
    expect([days[0]!.date, days.at(-1)!.date]).toEqual([from, to]);
    expect(days.map((d) => d.date)).toEqual([...days.map((d) => d.date)].sort());
  });

  it.each([
    ["no query", ""],
    ["missing to", "?from=2026-11-30"],
    ["missing from", "?to=2026-11-30"],
    ["a bad from", "?from=2026-02-30&to=2026-03-01"],
    ["a wrong-format to", "?from=2026-11-30&to=30-11-2026"],
    ["from after to", "?from=2026-12-01&to=2026-11-30"],
    ["401 days", "?from=2026-01-01&to=2027-02-05"],
    ["five years", "?from=2022-01-01&to=2026-12-31"],
  ])("with %s returns 400 problem+json", async (_label, query) => {
    await expectProblem(await owner.send("GET", `/activity${query}`), 400);
  });

  it("never mixes in another user's tasks", async () => {
    await seedActivity();
    const days = await activity(other, "2026-11-29", "2026-12-04");
    expect(days).toEqual(["2026-11-29", "2026-11-30", "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04"].map(zero));
  });
});

describe("GET /activity/:date", () => {
  it.each([
    ["a day planned and done", "2026-12-01", { doneMinutes: 80, doneCount: 2, plannedMinutes: 80 }, ["T3", "T4"]],
    ["a day with done and open tasks", "2026-11-30", { doneMinutes: 30, doneCount: 1, plannedMinutes: 75 }, ["T1", "T2"]],
    ["a day with a task done late", "2026-12-02", { doneMinutes: 0, doneCount: 0, plannedMinutes: 15 }, ["T5"]],
    ["the IST day a late task was done", "2026-12-03", { doneMinutes: 15, doneCount: 1, plannedMinutes: 0 }, ["T5"]],
    ["an empty day", "2026-12-04", { doneMinutes: 0, doneCount: 0, plannedMinutes: 0 }, []],
  ])("drills into %s", async (_label, date, totals, titles) => {
    await seedActivity();
    const view = await activityDay(owner, date);
    expect(view.day).toEqual({ date, ...totals });
    expect(view.tasks.map((t) => t.title).sort()).toEqual(titles);
  });

  it("matches the totals GET /activity gives for the same day", async () => {
    await seedActivity();
    const days = await activity(owner, "2026-11-30", "2026-12-03");
    for (const day of days) expect((await activityDay(owner, day.date)).day).toEqual(day);
  });

  it.each([["2026-02-30"], ["2026-13-01"], ["30-11-2026"], ["today"]])("with %s returns 400 problem+json", async (date) => {
    await expectProblem(await owner.send("GET", `/activity/${date}`), 400);
  });

  it("never shows another user's tasks", async () => {
    await seedActivity();
    expect(await activityDay(other, "2026-12-01")).toEqual({ day: zero("2026-12-01"), tasks: [] });
  });
});

const tasksIn = async (user: TestClient, from: string, to: string) => {
  const res = await user.send("GET", `/tasks?from=${from}&to=${to}`);
  expect(res.status).toBe(200);
  expect(res.headers.get("content-type")).toContain("application/json");
  return TasksRangeResponse.parse(await res.json());
};

describe("GET /tasks", () => {
  it("groups tasks by day in /today order with empty days included", async () => {
    await createTask({ title: "Untimed", minutes: 10 });
    await createTask({ title: "Nine", startLocal: "09:00" });
    await createTask({ title: "Seven", startLocal: "07:00" });
    await createTask({ title: "Wednesday", plannedDate: "2026-12-02" });
    await createTask({ title: "Outside", plannedDate: "2026-12-07" });
    const { days } = await tasksIn(owner, "2026-11-30", "2026-12-06");
    expect(days.map((d) => [d.date, d.tasks.map((t) => t.title)])).toEqual([
      ["2026-11-30", ["Seven", "Nine", "Untimed"]],
      ["2026-12-01", []],
      ["2026-12-02", ["Wednesday"]],
      ["2026-12-03", []],
      ["2026-12-04", []],
      ["2026-12-05", []],
      ["2026-12-06", []],
    ]);
  });

  it("returns the same task objects as GET /today", async () => {
    await createTask({ startLocal: "07:30" });
    const done = await createTask({ title: "Done" });
    await owner.send("POST", `/tasks/${done.id}/complete`);
    const { days } = await tasksIn(owner, DAY, DAY);
    expect(days).toEqual([{ date: DAY, tasks: (await todayOf(owner)).tasks }]);
  });

  it("returns each seeded task's detail", async () => {
    expect((await owner.send("POST", "/plan/seed")).status).toBe(201);
    const { days } = await tasksIn(owner, "2026-11-30", "2026-12-01");
    const course = days.map((d) => d.tasks.find((t) => t.title === "AI course")!.detail);
    expect(course).toEqual(["LLM fundamentals", "APIs"]);
    expect(days[1]!.tasks.find((t) => t.title === "Recall")!.detail).toBe("Recall: LLM fundamentals");
  });

  it("returns a null detail for a manually created task", async () => {
    await createTask();
    const { days } = await tasksIn(owner, DAY, DAY);
    expect(days[0]!.tasks[0]!.detail).toBeNull();
  });

  it.each([
    ["a single day", "2026-11-30", "2026-11-30", 1],
    ["a week", "2026-11-30", "2026-12-06", 7],
    ["across a month end", "2027-01-28", "2027-02-03", 7],
    ["a leap February end", "2028-02-27", "2028-03-01", 4],
    ["exactly 42 days", "2026-11-30", "2027-01-10", 42],
  ])("covers %s from %s to %s in %i ordered days", async (_label, from, to, length) => {
    const { days } = await tasksIn(owner, from, to);
    expect(days).toHaveLength(length);
    expect([days[0]!.date, days.at(-1)!.date]).toEqual([from, to]);
    expect(days.map((d) => d.date)).toEqual([...days.map((d) => d.date)].sort());
  });

  it.each([
    ["no query", ""],
    ["missing to", "?from=2026-11-30"],
    ["missing from", "?to=2026-11-30"],
    ["a bad from", "?from=2026-02-30&to=2026-03-01"],
    ["a wrong-format to", "?from=2026-11-30&to=30-11-2026"],
    ["a non-date from", "?from=today&to=2026-11-30"],
    ["from after to", "?from=2026-12-01&to=2026-11-30"],
    ["43 days", "?from=2026-11-30&to=2027-01-11"],
    ["a year", "?from=2026-01-01&to=2026-12-31"],
  ])("with %s returns 400 problem+json", async (_label, query) => {
    await expectProblem(await owner.send("GET", `/tasks${query}`), 400);
  });

  it.each([
    ["anonymous", {}],
    ["a forged session", { cookie: "better-auth.session_token=forged.value" }],
  ])("as %s returns 401 problem+json", async (_label, headers) => {
    await createTask();
    await expectProblem(await ctx.client().send("GET", `/tasks?from=${DAY}&to=${DAY}`, undefined, headers), 401);
  });

  it("never shows another user's tasks", async () => {
    await createTask();
    await createTask({ plannedDate: "2026-12-01" });
    const { days } = await tasksIn(other, "2026-11-30", "2026-12-01");
    expect(days).toEqual([
      { date: "2026-11-30", tasks: [] },
      { date: "2026-12-01", tasks: [] },
    ]);
  });
});

describe("POST /tasks: CSRF", () => {
  const BASE = "http://localhost:3000";

  it.each([
    ["same-origin JSON", BASE, "application/json", 201],
    ["evil origin JSON", "https://evil.example", "application/json", 201],
    ["evil origin text/plain", "https://evil.example", "text/plain", 403],
    ["evil origin form post", "https://evil.example", "application/x-www-form-urlencoded", 403],
    ["no-origin form post", undefined, "application/x-www-form-urlencoded", 403],
    ["no-origin text/plain", undefined, "text/plain", 403],
  ])("%s (origin %s, %s) returns %i", async (_label, origin, contentType, status) => {
    const headers: Record<string, string> = { cookie: owner.cookieHeader(), "content-type": contentType };
    if (origin) headers.origin = origin;
    const res = await ctx.app.request(`${BASE}/tasks`, { method: "POST", headers, body: JSON.stringify(taskInput({ title: "Forged" })) });
    if (status === 403) await expectProblem(res, 403);
    else expect(res.status).toBe(status);
    const titles = (await todayOf(owner)).tasks.map((t) => t.title);
    expect(titles.includes("Forged")).toBe(status === 201);
  });
});

describe("unexpected database errors", () => {
  it("log nothing containing the user's content and return a generic 500", async () => {
    await ctx.db.execute(sql`alter table tasks add constraint tasks_reject_probe check (title <> 'secret-note')`);
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    try {
      const res = await owner.send("POST", "/tasks", taskInput({ title: "secret-note" }));
      const body = await expectProblem(res, 500);
      expect(body).toEqual({ type: "about:blank", title: "Internal Server Error", status: 500 });
      const logged = log.mock.calls.map((args) => args.map((arg) => (typeof arg === "string" ? arg : inspect(arg, { depth: 10 }))).join(" ")).join("\n");
      expect(logged).not.toContain("secret-note");
    } finally {
      log.mockRestore();
    }
  });
});
