import { beforeEach, describe, expect, it } from "vitest";
import { Task, TodayResponse, Track } from "@pgt/contracts";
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
    ["POST", "complete", "not-a-uuid"],
    ["POST", "uncomplete", "not-a-uuid"],
    ["DELETE", "", "not-a-uuid"],
  ])("%s /tasks/:id/%s with %s returns 404 problem+json", async (method, action, id) => {
    await expectProblem(await owner.send(method, `/tasks/${id}${action ? `/${action}` : ""}`), 404);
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
