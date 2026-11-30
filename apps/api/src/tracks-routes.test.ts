import { beforeEach, describe, expect, it } from "vitest";
import { Task, TodayResponse, Track, type TrackCreate } from "@pgt/contracts";
import { createTestApp, expectProblem, type TestClient } from "./http-client.fixture";

const MISSING_ID = "00000000-0000-4000-8000-000000000000";
const courseInput: TrackCreate = { name: "Rust course", template: "course", color: "azure" };

let ctx: Awaited<ReturnType<typeof createTestApp>>;
let owner: TestClient;
let other: TestClient;

beforeEach(async () => {
  ctx = await createTestApp();
  owner = await ctx.signedUp("owner@example.com");
  other = await ctx.signedUp("other@example.com");
});

const createOwnTrack = async (user: TestClient, input: TrackCreate = courseInput) => {
  const res = await user.send("POST", "/tracks", input);
  expect(res.status).toBe(201);
  return Track.parse(await res.json());
};

type Actor = "anonymous" | "forged" | "other" | "owner";
type Ids = { trackId: string; taskId: string };

const DAY = "2026-11-30";
const taskInput = (trackId: string) => ({ trackId, plannedDate: DAY, minutes: 30, title: "Active recall" });

const createOwnTask = async (user: TestClient, trackId: string) => {
  const res = await user.send("POST", "/tasks", taskInput(trackId));
  expect(res.status).toBe(201);
  return Task.parse(await res.json());
};

const routes = [
  { route: "GET /tracks", method: "GET", path: () => "/tracks", body: undefined, other: 200, owner: 200 },
  { route: "POST /tracks", method: "POST", path: () => "/tracks", body: { name: "New", template: "blank", color: "violet" }, other: 201, owner: 201 },
  { route: "GET /tracks/:id", method: "GET", path: ({ trackId }: Ids) => `/tracks/${trackId}`, body: undefined, other: 404, owner: 200 },
  { route: "PATCH /tracks/:id", method: "PATCH", path: ({ trackId }: Ids) => `/tracks/${trackId}`, body: { name: "Hijacked" }, other: 404, owner: 200 },
  { route: "DELETE /tracks/:id", method: "DELETE", path: ({ trackId }: Ids) => `/tracks/${trackId}`, body: undefined, other: 404, owner: 204 },
  { route: "GET /tracks/:id/unknown", method: "GET", path: ({ trackId }: Ids) => `/tracks/${trackId}/unknown`, body: undefined, other: 404, owner: 404 },
  { route: "GET /today", method: "GET", path: () => `/today?date=${DAY}`, body: undefined, other: 200, owner: 200 },
  { route: "POST /tasks", method: "POST", path: () => "/tasks", body: ({ trackId }: Ids) => taskInput(trackId), other: 404, owner: 201 },
  { route: "POST /tasks/:id/complete", method: "POST", path: ({ taskId }: Ids) => `/tasks/${taskId}/complete`, body: undefined, other: 404, owner: 200 },
  { route: "POST /tasks/:id/uncomplete", method: "POST", path: ({ taskId }: Ids) => `/tasks/${taskId}/uncomplete`, body: undefined, other: 404, owner: 200 },
  { route: "DELETE /tasks/:id", method: "DELETE", path: ({ taskId }: Ids) => `/tasks/${taskId}`, body: undefined, other: 404, owner: 204 },
  { route: "POST /plan/seed", method: "POST", path: () => "/plan/seed", body: undefined, other: 201, owner: 201 },
  { route: "POST /plan/reschedule", method: "POST", path: () => "/plan/reschedule", body: { date: DAY }, other: 200, owner: 200 },
  { route: "GET /plan", method: "GET", path: () => "/plan", body: undefined, other: 404, owner: 404 },
  { route: "PATCH /tasks/:id/move", method: "PATCH", path: ({ taskId }: Ids) => `/tasks/${taskId}/move`, body: { plannedDate: "2026-12-01" }, other: 404, owner: 200 },
  { route: "GET /activity", method: "GET", path: () => `/activity?from=${DAY}&to=${DAY}`, body: undefined, other: 200, owner: 200 },
  { route: "GET /activity/:date", method: "GET", path: () => `/activity/${DAY}`, body: undefined, other: 200, owner: 200 },
  { route: "GET /plan/calendar.ics", method: "GET", path: () => "/plan/calendar.ics", body: undefined, other: 200, owner: 200 },
] as const;

const actors: Actor[] = ["anonymous", "forged", "other", "owner"];

describe("tracks and tasks authz matrix", () => {
  it.each(
    routes.flatMap((row) =>
      actors.map((actor) => ({ ...row, actor, expected: actor === "anonymous" || actor === "forged" ? 401 : row[actor] })),
    ),
  )("$route as $actor returns $expected", async ({ method, path, body, actor, expected }) => {
    const track = await createOwnTrack(owner);
    const task = await createOwnTask(owner, track.id);
    const ids = { trackId: track.id, taskId: task.id };
    const caller = actor === "owner" ? owner : actor === "other" ? other : ctx.client();
    const forged = actor === "forged" ? { cookie: "better-auth.session_token=forged.value" } : {};
    const res = await caller.send(method, path(ids), typeof body === "function" ? body(ids) : body, forged);
    if (expected >= 400) await expectProblem(res, expected);
    else expect(res.status).toBe(expected);
    if (actor !== "owner") {
      const check = await owner.send("GET", `/tracks/${track.id}`);
      expect(check.status).toBe(200);
      expect(Track.parse(await check.json())).toEqual(track);
      const today = TodayResponse.parse(await (await owner.send("GET", `/today?date=${DAY}`)).json());
      expect(today.tasks).toEqual([task]);
    }
  });
});

describe("tracks routes: behaviour", () => {
  it("POST /tracks returns 201 with a Track matching the input", async () => {
    const res = await owner.send("POST", "/tracks", courseInput);
    expect(res.status).toBe(201);
    expect(res.headers.get("content-type")).toContain("application/json");
    const track = Track.parse(await res.json());
    expect(track).toMatchObject({ ...courseInput, parentId: null });
  });

  it("GET /tracks lists only the caller's tracks", async () => {
    const a = await createOwnTrack(owner);
    const b = await createOwnTrack(owner, { name: "Guitar", template: "skill", color: "ember" });
    await createOwnTrack(other, { name: "Other's habit", template: "habit", color: "violet" });
    const res = await owner.send("GET", "/tracks");
    expect(res.status).toBe(200);
    const list = Track.array().parse(await res.json());
    expect(list.map((t) => t.id).sort()).toEqual([a.id, b.id].sort());
  });

  it("GET /tracks/:id returns the caller's track", async () => {
    const created = await createOwnTrack(owner);
    const res = await owner.send("GET", `/tracks/${created.id}`);
    expect(res.status).toBe(200);
    expect(Track.parse(await res.json())).toEqual(created);
  });

  it.each([
    ["name", { name: "Renamed" }],
    ["color", { color: "crimson" }],
    ["name and color", { name: "Both", color: "spruce" }],
  ] as const)("PATCH /tracks/:id changes %s and persists", async (_label, patch) => {
    const created = await createOwnTrack(owner);
    const res = await owner.send("PATCH", `/tracks/${created.id}`, patch);
    expect(res.status).toBe(200);
    expect(Track.parse(await res.json())).toMatchObject(patch);
    const reread = Track.parse(await (await owner.send("GET", `/tracks/${created.id}`)).json());
    expect(reread).toMatchObject(patch);
  });

  it("DELETE /tracks/:id returns 204 with no body and the track is gone", async () => {
    const created = await createOwnTrack(owner);
    const res = await owner.send("DELETE", `/tracks/${created.id}`);
    expect(res.status).toBe(204);
    expect(await res.text()).toBe("");
    await expectProblem(await owner.send("GET", `/tracks/${created.id}`), 404);
    await expectProblem(await owner.send("DELETE", `/tracks/${created.id}`), 404);
  });

  it.each([
    ["GET", MISSING_ID],
    ["PATCH", MISSING_ID],
    ["DELETE", MISSING_ID],
    ["GET", "not-a-uuid"],
    ["PATCH", "not-a-uuid"],
    ["DELETE", "not-a-uuid"],
  ])("%s /tracks/%s returns 404 problem+json", async (method, id) => {
    const res = await owner.send(method, `/tracks/${id}`, method === "PATCH" ? { name: "x" } : undefined);
    await expectProblem(res, 404);
  });

  it.each([
    ["POST", "empty name", { ...courseInput, name: "" }],
    ["POST", "name too long", { ...courseInput, name: "a".repeat(81) }],
    ["POST", "bad template", { ...courseInput, template: "diet" }],
    ["POST", "bad color", { ...courseInput, color: "pink" }],
    ["POST", "missing fields", {}],
    ["POST", "a non-object body", [courseInput]],
    ["POST", "malformed JSON", "{not json"],
    ["PATCH", "empty name", { name: "" }],
    ["PATCH", "bad color", { color: "pink" }],
    ["PATCH", "bad parentId", { parentId: "not-a-uuid" }],
    ["PATCH", "malformed JSON", "{not json"],
  ])("%s with %s returns 400 problem+json and changes nothing", async (method, _label, body) => {
    const existing = await createOwnTrack(owner);
    const path = method === "POST" ? "/tracks" : `/tracks/${existing.id}`;
    await expectProblem(await owner.send(method, path, body), 400);
    const list = Track.array().parse(await (await owner.send("GET", "/tracks")).json());
    expect(list).toEqual([existing]);
  });

  it.each([
    ["POST /tracks with parentId", (parentId: string) => owner.send("POST", "/tracks", { ...courseInput, parentId })],
    ["PATCH /tracks/:id with parentId", async (parentId: string) => {
      const own = await createOwnTrack(owner);
      return owner.send("PATCH", `/tracks/${own.id}`, { parentId });
    }],
  ])("%s of another user's track returns 404 problem+json", async (_label, act) => {
    const othersTrack = await createOwnTrack(other);
    await expectProblem(await act(othersTrack.id), 404);
    const ownList = Track.array().parse(await (await owner.send("GET", "/tracks")).json());
    expect(ownList.every((t) => t.parentId === null)).toBe(true);
  });
});
