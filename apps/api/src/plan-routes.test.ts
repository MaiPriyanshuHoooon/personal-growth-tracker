import { sql } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { PlanResponse, RescheduleResponse, Task, TodayResponse, Track } from "@pgt/contracts";
import { tasks } from "./db/schema";
import { addDays } from "./modules/planning/index";
import { createTestApp, expectProblem, type TestClient } from "./http-client.fixture";

let clock: Date;
let ctx: Awaited<ReturnType<typeof createTestApp>>;
let owner: TestClient;

beforeEach(async () => {
  clock = new Date("2026-11-30T04:00:00.000Z");
  ctx = await createTestApp({ now: () => clock });
  owner = await ctx.signedUp("owner@example.com");
});

const seed = async () => {
  const res = await owner.send("POST", "/plan/seed");
  expect(res.status).toBe(201);
  return PlanResponse.parse(await res.json());
};

const todayOf = async (date: string) => TodayResponse.parse(await (await owner.send("GET", `/today?date=${date}`)).json());

describe("plan routes", () => {
  it("POST /plan/seed returns 201 first and 200 once seeded", async () => {
    const first = await seed();
    const again = await owner.send("POST", "/plan/seed");
    expect(again.status).toBe(200);
    expect(PlanResponse.parse(await again.json()).plan.id).toBe(first.plan.id);
  });

  it("GET /plan returns phases, 34 weeks, checkpoints and progress", async () => {
    await seed();
    const res = await owner.send("GET", "/plan");
    expect(res.status).toBe(200);
    const view = PlanResponse.parse(await res.json());
    expect(view.phases.map((p) => p.name)).toEqual(["AI engineering", "DSA, backend, design", "Depth and project", "Interview sprint"]);
    expect(view.weeks).toHaveLength(34);
    expect(view.checkpoints).toHaveLength(4);
    expect(view.progress).toMatchObject({ doneTasks: 0 });
  });

  it("GET /plan before seeding returns 404 problem+json", async () => {
    await expectProblem(await owner.send("GET", "/plan"), 404);
  });

  it.each([
    ["a bad date", { date: "2026-13-01" }],
    ["a non-object body", ["2026-12-01"]],
  ])("POST /plan/reschedule with %s returns 400 problem+json", async (_label, body) => {
    await expectProblem(await owner.send("POST", "/plan/reschedule", body), 400);
  });

  it("POST /plan/reschedule without a body uses IST today from the clock", async () => {
    await seed();
    clock = new Date("2026-11-30T18:30:00.000Z");
    const res = await owner.send("POST", "/plan/reschedule");
    expect(res.status).toBe(200);
    expect(RescheduleResponse.parse(await res.json()).moved).toBeGreaterThan(0);
    expect((await todayOf("2026-11-30")).tasks).toEqual([]);
  });
});

describe("M2 acceptance", () => {
  it("after seed, Today on 2026-11-30 shows Week 1 Phase 1 blocks totalling 120 minutes", async () => {
    await seed();
    const today = await todayOf("2026-11-30");
    expect(today.tasks.map((t) => [t.title, t.minutes])).toEqual([
      ["Recall", 10],
      ["AI course", 75],
      ["Notes", 5],
      ["Google Skills", 30],
    ]);
    expect(today.totals.plannedMinutes).toBe(120);
  });

  it.each([
    ["2026-11-30", "AI course", "LLM fundamentals"],
    ["2026-12-01", "AI course", "APIs"],
    ["2026-12-01", "Recall", "Recall: LLM fundamentals"],
  ])("after seed, GET /today on %s shows %s with detail %s", async (date, title, detail) => {
    await seed();
    expect((await todayOf(date)).tasks.find((t) => t.title === title)!.detail).toBe(detail);
  });

  it("a missed 2026-11-30 moves forward on reschedule without any day exceeding capacity", async () => {
    await seed();
    const missed = (await todayOf("2026-11-30")).tasks;
    const res = await owner.send("POST", "/plan/reschedule", { date: "2026-12-01" });
    expect(res.status).toBe(200);
    expect(RescheduleResponse.parse(await res.json()).moved).toBeGreaterThan(0);
    expect((await todayOf("2026-11-30")).tasks).toEqual([]);
    const moved = await todayOf("2026-12-01");
    expect(moved.tasks.map((t) => t.id)).toEqual(missed.map((t) => t.id));
    expect(moved.tasks.every((t) => t.originalDate === "2026-11-30")).toBe(true);
    const rows = await ctx.db.select().from(tasks);
    const perDay = rows.reduce<Record<string, number>>((acc, t) => ({ ...acc, [t.plannedDate]: (acc[t.plannedDate] ?? 0) + t.minutes }), {});
    expect(Object.values(perDay).every((m) => m <= 120)).toBe(true);
    expect(rows.filter((t) => t.originalDate !== null).every((t) => t.plannedDate > t.originalDate!)).toBe(true);
  });
});

const createTrackFor = async (user: TestClient) =>
  Track.parse(await (await user.send("POST", "/tracks", { name: "DSA", template: "course", color: "azure" })).json()).id;

const createTaskFor = async (user: TestClient, trackId: string, plannedDate: string, title: string, startLocal?: string) => {
  const res = await user.send("POST", "/tasks", { trackId, plannedDate, title, minutes: 30, ...(startLocal ? { startLocal } : {}) });
  expect(res.status).toBe(201);
  return Task.parse(await res.json());
};

const calendarTasks = async () => {
  const trackId = await createTrackFor(owner);
  const other = await ctx.signedUp("other@example.com");
  const created = {
    yesterday: await createTaskFor(owner, trackId, "2026-11-29", "Yesterday"),
    todayTimed: await createTaskFor(owner, trackId, "2026-11-30", "Today timed", "07:30"),
    tomorrow: await createTaskFor(owner, trackId, "2026-12-01", "Tomorrow"),
    done: await createTaskFor(owner, trackId, "2026-12-01", "Done already"),
    lastDay: await createTaskFor(owner, trackId, "2027-01-28", "Day 60"),
    tooFar: await createTaskFor(owner, trackId, "2027-01-29", "Day 61"),
    others: await createTaskFor(other, await createTrackFor(other), "2026-12-01", "Other's task"),
  };
  expect((await owner.send("POST", `/tasks/${created.done.id}/complete`)).status).toBe(200);
  return created;
};

const uidsIn = (ics: string) =>
  ics
    .replace(/\r\n /g, "")
    .split("\r\n")
    .filter((l) => l.startsWith("UID:"))
    .map((l) => l.slice(4).replace("@mypersonalgrowth", ""));

describe("GET /plan/calendar.ics", () => {
  it.each([
    ["IST morning on 30 Nov", "2026-11-30T04:00:00.000Z", ["todayTimed", "tomorrow", "lastDay"]],
    ["IST midnight into 1 Dec", "2026-11-30T18:30:00.000Z", ["tomorrow", "lastDay", "tooFar"]],
  ] as const)("at %s lists open tasks in the next 60 IST days only", async (_label, now, expected) => {
    const created = await calendarTasks();
    clock = new Date(now);
    const res = await owner.send("GET", "/plan/calendar.ics");
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toMatch(/^text\/calendar/);
    const ics = await res.text();
    expect(ics.startsWith("BEGIN:VCALENDAR\r\n")).toBe(true);
    expect(uidsIn(ics).sort()).toEqual(expected.map((key) => created[key].id).sort());
  });

  it("renders timed tasks in Asia/Kolkata and untimed tasks as all-day", async () => {
    const created = await calendarTasks();
    const ics = (await (await owner.send("GET", "/plan/calendar.ics")).text()).replace(/\r\n /g, "");
    const event = (id: string) => ics.split("BEGIN:VEVENT").find((block) => block.includes(`UID:${id}@mypersonalgrowth`))!;
    expect(event(created.todayTimed.id)).toContain("DTSTART;TZID=Asia/Kolkata:20261130T073000\r\n");
    expect(event(created.todayTimed.id)).toContain("SUMMARY:Today timed\r\n");
    expect(event(created.tomorrow.id)).toContain("DTSTART;VALUE=DATE:20261201\r\n");
  });

  it("returns an empty calendar for a user with no tasks", async () => {
    const res = await owner.send("GET", "/plan/calendar.ics");
    expect(res.status).toBe(200);
    const ics = await res.text();
    expect(ics).toContain("END:VCALENDAR\r\n");
    expect(ics).not.toContain("BEGIN:VEVENT");
  });
});

const detailRows = async () =>
  (
    await ctx.db.execute<{ user_id: string; title: string; planned_date: string; detail: string | null; plan_week_id: string | null }>(
      sql`select user_id, title, planned_date::text as planned_date, detail, plan_week_id from tasks`,
    )
  ).rows;

const courseDetailOn = async (date: string) => (await todayOf(date)).tasks.find((t) => t.title === "AI course")!.detail;

describe("GET /plan backfills task detail", () => {
  it("fills null detail on the caller's planned tasks and leaves another user's untouched", async () => {
    const other = await ctx.signedUp("other@example.com");
    await seed();
    expect((await other.send("POST", "/plan/seed")).status).toBe(201);
    await ctx.db.execute(sql`update tasks set detail = null`);
    expect((await owner.send("GET", "/plan")).status).toBe(200);
    expect(await courseDetailOn("2026-11-30")).toBe("LLM fundamentals");
    expect(await courseDetailOn("2026-12-02")).toBe("streaming");
    const rows = await detailRows();
    const ownerId = rows.find((r) => r.detail !== null)!.user_id;
    expect(rows.filter((r) => r.user_id !== ownerId).every((r) => r.detail === null)).toBe(true);
    const othersToday = TodayResponse.parse(await (await other.send("GET", "/today?date=2026-11-30")).json());
    expect(othersToday.tasks.every((t) => t.detail === null)).toBe(true);
  });

  it("uses originalDate for the weekday of a moved task", async () => {
    await seed();
    await ctx.db.execute(
      sql`update tasks set detail = null, planned_date = '2026-12-14', original_date = '2026-12-01' where title = 'AI course' and planned_date = '2026-12-01'`,
    );
    await ctx.db.execute(sql`update tasks set detail = null`);
    expect((await owner.send("GET", "/plan")).status).toBe(200);
    const moved = (await todayOf("2026-12-14")).tasks.find((t) => t.title === "AI course" && t.originalDate === "2026-12-01")!;
    expect(moved.detail).toBe("APIs");
  });

  it("keeps an existing detail and never fills tasks without a plan week", async () => {
    await seed();
    const trackId = await createTrackFor(owner);
    const manual = await createTaskFor(owner, trackId, "2026-11-30", "Manual");
    await ctx.db.execute(sql`update tasks set detail = 'Custom' where title = 'AI course' and planned_date = '2026-11-30'`);
    await ctx.db.execute(sql`update tasks set detail = null where title = 'AI course' and planned_date = '2026-12-01'`);
    expect((await owner.send("GET", "/plan")).status).toBe(200);
    expect(await courseDetailOn("2026-11-30")).toBe("Custom");
    expect(await courseDetailOn("2026-12-01")).toBe("APIs");
    expect((await todayOf("2026-11-30")).tasks.find((t) => t.id === manual.id)!.detail).toBeNull();
  });

  it("is a no-op the second time", async () => {
    await seed();
    await ctx.db.execute(sql`update tasks set detail = null`);
    await owner.send("GET", "/plan");
    const first = await detailRows();
    await owner.send("GET", "/plan");
    expect(await detailRows()).toEqual(first);
  });
});

const MISSING_ID = "00000000-0000-4000-8000-000000000000";
const BASE = "http://localhost:3000";

const seedBlank = async (user: TestClient = owner, weeks = 3, startDate = "2026-12-07") => {
  const res = await user.send("POST", "/plan/seed", { template: "blank", weeks, startDate });
  expect(res.status).toBe(201);
  return PlanResponse.parse(await res.json());
};

const planOf = async (user: TestClient = owner) => PlanResponse.parse(await (await user.send("GET", "/plan")).json());

const okPlan = async (res: Response, status = 200) => {
  expect(res.status).toBe(status);
  return PlanResponse.parse(await res.json());
};

describe("POST /plan/seed with a template", () => {
  it.each([
    ["no body", undefined],
    ["the default template", { template: "default" }],
  ])("%s seeds the starter roadmap", async (_label, body) => {
    const view = await okPlan(await owner.send("POST", "/plan/seed", body), 201);
    expect(view.plan.startDate).toBe("2026-11-30");
    expect(view.weeks).toHaveLength(34);
    expect((await todayOf("2026-11-30")).totals.plannedMinutes).toBe(120);
  });

  it("the default template with a start date starts there", async () => {
    const view = await okPlan(await owner.send("POST", "/plan/seed", { template: "default", startDate: "2026-12-07" }), 201);
    expect(view.plan.startDate).toBe("2026-12-07");
    expect((await todayOf("2026-11-30")).tasks).toEqual([]);
    expect((await todayOf("2026-12-07")).totals.plannedMinutes).toBe(120);
  });

  it.each([1, 5, 104])("a blank plan of %i weeks has one phase and no tasks", async (weeks) => {
    const view = await seedBlank(owner, weeks);
    expect(view.weeks).toHaveLength(weeks);
    expect(view.phases.map((p) => p.number)).toEqual([1]);
    expect(view.progress).toEqual({ totalTasks: 0, doneTasks: 0 });
    expect((await todayOf("2026-12-07")).tasks).toEqual([]);
  });

  it("a second seed returns 200 with the existing plan whatever the body", async () => {
    const first = await seedBlank();
    const again = await okPlan(await owner.send("POST", "/plan/seed", { template: "default" }));
    expect(again.plan.id).toBe(first.plan.id);
    expect(again.weeks).toHaveLength(3);
  });
});

describe("roadmap editor routes", () => {
  it("PATCH /plan renames and sets daily capacity", async () => {
    await seedBlank();
    const view = await okPlan(await owner.send("PATCH", "/plan", { name: "My roadmap", dailyCapacityMin: 90 }));
    expect(view.plan).toMatchObject({ name: "My roadmap", dailyCapacityMin: 90 });
    expect((await planOf()).plan.name).toBe("My roadmap");
  });

  it("PATCH /plan with a later start date shifts phases, weeks and tasks by the delta", async () => {
    const before = await seed();
    const firstDay = (await todayOf("2026-11-30")).tasks.map((t) => t.id);
    const view = await okPlan(await owner.send("PATCH", "/plan", { startDate: "2026-12-14" }));
    expect(view.plan).toMatchObject({ startDate: "2026-12-14", endDate: "2027-08-08" });
    expect(view.phases.map((p) => p.startDate)).toEqual(before.phases.map((p) => addDays(p.startDate, 14)));
    expect(view.phases.map((p) => p.endDate)).toEqual(before.phases.map((p) => addDays(p.endDate, 14)));
    expect(view.weeks.map((w) => w.startDate)).toEqual(before.weeks.map((w) => addDays(w.startDate, 14)));
    expect(view.checkpoints.map((c) => c.date)).toEqual(before.checkpoints.map((c) => addDays(c.date, 14)));
    expect((await todayOf("2026-11-30")).tasks).toEqual([]);
    expect((await todayOf("2026-12-14")).tasks.map((t) => t.id)).toEqual(firstDay);
  });

  it("PATCH /plan/phases/:number updates the phase", async () => {
    await seedBlank();
    const view = await okPlan(await owner.send("PATCH", "/plan/phases/1", { name: "Basics", targets: "Arrays", checkpoint: "Mock" }));
    expect(view.phases[0]).toMatchObject({ number: 1, name: "Basics", targets: "Arrays", checkpoint: "Mock" });
  });

  it("POST /plan/phases appends a phase, DELETE removes a phase together with its weeks", async () => {
    await seedBlank();
    const view = await okPlan(await owner.send("POST", "/plan/phases", { name: "Extra" }), 201);
    expect(view.phases.at(-1)).toMatchObject({ number: 2, name: "Extra" });
    const left = await okPlan(await owner.send("DELETE", "/plan/phases/1"));
    expect(left.phases.map((p) => p.name)).toEqual(["Extra"]);
    expect(left.weeks).toHaveLength(0);
    await expectProblem(await owner.send("DELETE", "/plan/phases/2"), 404);
    await expectProblem(await owner.send("POST", "/plan/phases", { name: "" }), 400);
  });

  it("POST /plan/weeks appends a week after the last one", async () => {
    await seedBlank();
    const view = await okPlan(await owner.send("POST", "/plan/weeks", { topics: "Graphs" }), 201);
    expect(view.weeks.at(-1)).toMatchObject({ weekNo: 4, phaseNumber: 1, startDate: "2026-12-28", topics: "Graphs" });
  });

  it("PATCH /plan/weeks/:weekNo updates topics", async () => {
    await seedBlank();
    const view = await okPlan(await owner.send("PATCH", "/plan/weeks/2", { topics: "Trees" }));
    expect(view.weeks[1]).toMatchObject({ weekNo: 2, topics: "Trees" });
  });

  it("DELETE /plan/weeks/:weekNo removes its tasks, renumbers and shifts later weeks back 7 days", async () => {
    const before = await seed();
    const week2Day = (await todayOf("2026-12-07")).tasks;
    const week3Day = (await todayOf("2026-12-14")).tasks.map((t) => t.id);
    const view = await okPlan(await owner.send("DELETE", "/plan/weeks/2"));
    expect(view.weeks).toHaveLength(33);
    expect(view.weeks[1]).toMatchObject({ weekNo: 2, startDate: "2026-12-07", topics: before.weeks[2]!.topics });
    expect((await todayOf("2026-12-07")).tasks.map((t) => t.id)).toEqual(week3Day);
    for (const task of week2Day) await expectProblem(await owner.send("POST", `/tasks/${task.id}/complete`), 404);
  });

  it("PATCH /tasks/:id edits title, minutes and day of a planned task", async () => {
    await seed();
    const [task] = (await todayOf("2026-11-30")).tasks;
    const res = await owner.send("PATCH", `/tasks/${task!.id}`, { title: "Edited", minutes: 45, plannedDate: "2026-12-02" });
    expect(res.status).toBe(200);
    expect(Task.parse(await res.json())).toMatchObject({ id: task!.id, title: "Edited", minutes: 45, plannedDate: "2026-12-02" });
    expect((await todayOf("2026-12-02")).tasks.find((t) => t.id === task!.id)).toMatchObject({ title: "Edited", minutes: 45 });
  });

  it("DELETE /plan returns 204, removes the plan and its tasks, then seeding again works", async () => {
    await seed();
    const res = await owner.send("DELETE", "/plan");
    expect(res.status).toBe(204);
    expect(await res.text()).toBe("");
    await expectProblem(await owner.send("GET", "/plan"), 404);
    expect((await todayOf("2026-11-30")).tasks).toEqual([]);
    await expectProblem(await owner.send("DELETE", "/plan"), 404);
    const view = await seedBlank(owner, 2);
    expect(view.weeks).toHaveLength(2);
  });

  it.each([
    ["PATCH", "/plan", { name: "x" }],
    ["PATCH", "/plan/phases/1", { name: "x" }],
    ["POST", "/plan/phases", { name: "x" }],
    ["DELETE", "/plan/phases/1", undefined],
    ["POST", "/plan/weeks", { topics: "x" }],
    ["PATCH", "/plan/weeks/1", { topics: "x" }],
    ["DELETE", "/plan/weeks/1", undefined],
    ["DELETE", "/plan", undefined],
  ])("%s %s without a plan returns 404 while another user has one", async (method, path, body) => {
    const other = await ctx.signedUp("other@example.com");
    await seedBlank(other);
    await expectProblem(await owner.send(method, path, body), 404);
    expect((await planOf(other)).weeks).toHaveLength(3);
  });

  it.each([
    ["PATCH", "/plan/phases/2", { name: "x" }],
    ["PATCH", "/plan/phases/abc", { name: "x" }],
    ["PATCH", "/plan/weeks/4", { topics: "x" }],
    ["PATCH", "/plan/weeks/0", { topics: "x" }],
    ["PATCH", "/plan/weeks/abc", { topics: "x" }],
    ["DELETE", "/plan/weeks/4", undefined],
    ["DELETE", "/plan/weeks/abc", undefined],
    ["DELETE", "/plan/phases/2", undefined],
    ["DELETE", "/plan/phases/0", undefined],
    ["DELETE", "/plan/phases/abc", undefined],
    ["DELETE", "/plan/phases/99999999999", undefined],
    ["PATCH", "/plan/weeks/99999999999", { topics: "x" }],
  ])("%s %s on a missing phase or week returns 404 and changes nothing", async (method, path, body) => {
    const before = await seedBlank();
    await expectProblem(await owner.send(method, path, body), 404);
    expect(await planOf()).toEqual(before);
  });

  it.each([
    ["PATCH /plan with an empty name", "PATCH", "/plan", { name: "" }],
    ["PATCH /plan with a bad start date", "PATCH", "/plan", { startDate: "2026-02-30" }],
    ["PATCH /plan with capacity 601", "PATCH", "/plan", { dailyCapacityMin: 601 }],
    ["PATCH /plan with malformed JSON", "PATCH", "/plan", "{not json"],
    ["PATCH /plan/phases/1 with a 501-char target", "PATCH", "/plan/phases/1", { targets: "a".repeat(501) }],
    ["POST /plan/weeks with empty topics", "POST", "/plan/weeks", { topics: "" }],
    ["POST /plan/weeks with 501-char topics", "POST", "/plan/weeks", { topics: "a".repeat(501) }],
    ["POST /plan/weeks with phase 0", "POST", "/plan/weeks", { topics: "x", phaseNumber: 0 }],
    ["PATCH /plan/weeks/1 with no topics", "PATCH", "/plan/weeks/1", {}],
    ["PATCH /plan/weeks/1 with a non-object body", "PATCH", "/plan/weeks/1", ["x"]],
  ])("%s returns 400 problem+json and changes nothing", async (_label, method, path, body) => {
    const before = await seedBlank();
    await expectProblem(await owner.send(method, path, body), 400);
    expect(await planOf()).toEqual(before);
  });

  it.each([
    ["an unknown template", { template: "custom" }],
    ["0 blank weeks", { template: "blank", weeks: 0 }],
    ["105 blank weeks", { template: "blank", weeks: 105 }],
    ["a bad start date", { template: "default", startDate: "2026-02-30" }],
    ["a non-object body", ["blank"]],
  ])("POST /plan/seed with %s returns 400 and creates nothing", async (_label, body) => {
    await expectProblem(await owner.send("POST", "/plan/seed", body), 400);
    await expectProblem(await owner.send("GET", "/plan"), 404);
  });

  it.each([
    ["minutes 4", { minutes: 4 }],
    ["minutes 601", { minutes: 601 }],
    ["an empty title", { title: "" }],
    ["a bad date", { plannedDate: "2026-02-30" }],
    ["a non-object body", ["x"]],
  ])("PATCH /tasks/:id with %s returns 400 and changes nothing", async (_label, body) => {
    await seed();
    const [task] = (await todayOf("2026-11-30")).tasks;
    await expectProblem(await owner.send("PATCH", `/tasks/${task!.id}`, body), 400);
    expect((await todayOf("2026-11-30")).tasks[0]).toEqual(task);
  });

  it("PATCH /tasks/:id on another user's task returns 404 and changes nothing", async () => {
    const other = await ctx.signedUp("other@example.com");
    expect((await other.send("POST", "/plan/seed")).status).toBe(201);
    const othersTask = TodayResponse.parse(await (await other.send("GET", "/today?date=2026-11-30")).json()).tasks[0]!;
    await expectProblem(await owner.send("PATCH", `/tasks/${othersTask.id}`, { title: "Hijacked" }), 404);
    const after = TodayResponse.parse(await (await other.send("GET", "/today?date=2026-11-30")).json()).tasks[0]!;
    expect(after.title).toBe(othersTask.title);
  });

  it.each([
    ["POST", "/plan/seed", { template: "blank", weeks: 2 }],
    ["PATCH", "/plan", { name: "x" }],
    ["PATCH", "/plan/phases/1", { name: "x" }],
    ["POST", "/plan/weeks", { topics: "x" }],
    ["PATCH", "/plan/weeks/1", { topics: "x" }],
    ["DELETE", "/plan/weeks/1", undefined],
    ["DELETE", "/plan", undefined],
    ["PATCH", `/tasks/${MISSING_ID}`, { title: "x" }],
  ])("%s %s signed out returns 401 and changes nothing", async (method, path, body) => {
    const before = await seedBlank();
    for (const headers of [{}, { cookie: "better-auth.session_token=forged.value" }]) {
      await expectProblem(await ctx.client().send(method, path, body, headers), 401);
    }
    expect(await planOf()).toEqual(before);
  });
});

describe("PATCH /plan: CSRF", () => {
  it.each([
    ["same-origin JSON", BASE, "application/json", 200],
    ["evil origin JSON", "https://evil.example", "application/json", 200],
    ["evil origin text/plain", "https://evil.example", "text/plain", 403],
    ["evil origin form post", "https://evil.example", "application/x-www-form-urlencoded", 403],
    ["no-origin form post", undefined, "application/x-www-form-urlencoded", 403],
    ["no-origin text/plain", undefined, "text/plain", 403],
  ])("%s (origin %s, %s) returns %i", async (_label, origin, contentType, status) => {
    await seedBlank();
    const headers: Record<string, string> = { cookie: owner.cookieHeader(), "content-type": contentType };
    if (origin) headers.origin = origin;
    const res = await ctx.app.request(`${BASE}/plan`, { method: "PATCH", headers, body: JSON.stringify({ name: "Forged" }) });
    if (status === 403) await expectProblem(res, 403);
    else expect(res.status).toBe(status);
    expect((await planOf()).plan.name === "Forged").toBe(status === 200);
  });
});
