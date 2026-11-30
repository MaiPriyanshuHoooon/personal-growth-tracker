import { sql } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { PlanResponse, RescheduleResponse, Task, TodayResponse, Track } from "@pgt/contracts";
import { tasks } from "./db/schema";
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
