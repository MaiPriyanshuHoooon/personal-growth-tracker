import { beforeEach, describe, expect, it } from "vitest";
import { GuitarExercise, PracticeSession, RepertoireItem, TempoDetail, TempoLog } from "@pgt/contracts";
import { tempoLogs } from "./db/schema";
import { createTestApp, expectProblem, type TestClient } from "./http-client.fixture";

const MISSING_ID = "00000000-0000-4000-8000-000000000000";
const exerciseInput = { name: "Spider walk", kind: "technique", targetBpm: 120 };
const songInput = { title: "Blackbird", artist: "The Beatles" };
const sessionInput = { minutes: 25, note: "Scales" };

let clock: Date;
let ctx: Awaited<ReturnType<typeof createTestApp>>;
let owner: TestClient;
let other: TestClient;

beforeEach(async () => {
  clock = new Date("2026-11-30T04:00:00.000Z");
  ctx = await createTestApp({ now: () => clock });
  owner = await ctx.signedUp("owner@example.com");
  other = await ctx.signedUp("other@example.com");
});

const tick = () => {
  clock = new Date(clock.getTime() + 60_000);
};

const createExercise = async (user: TestClient = owner, overrides: Record<string, unknown> = {}) => {
  const res = await user.send("POST", "/guitar/exercises", { ...exerciseInput, ...overrides });
  expect(res.status).toBe(201);
  expect(res.headers.get("content-type")).toContain("application/json");
  return GuitarExercise.parse(await res.json());
};

const listExercises = async (user: TestClient = owner) => {
  const res = await user.send("GET", "/guitar/exercises");
  expect(res.status).toBe(200);
  return GuitarExercise.array().parse(await res.json());
};

const logTempo = async (exerciseId: string, bpm: number, clean: boolean, user: TestClient = owner) => {
  tick();
  const res = await user.send("POST", `/guitar/exercises/${exerciseId}/tempo`, { bpm, clean });
  expect(res.status).toBe(201);
  return TempoLog.parse(await res.json());
};

const tempoOf = async (exerciseId: string, user: TestClient = owner) => {
  const res = await user.send("GET", `/guitar/exercises/${exerciseId}/tempo`);
  expect(res.status).toBe(200);
  return TempoDetail.parse(await res.json());
};

const createSong = async (user: TestClient = owner, overrides: Record<string, unknown> = {}) => {
  const res = await user.send("POST", "/guitar/repertoire", { ...songInput, ...overrides });
  expect(res.status).toBe(201);
  return RepertoireItem.parse(await res.json());
};

const listSongs = async (user: TestClient = owner) => {
  const res = await user.send("GET", "/guitar/repertoire");
  expect(res.status).toBe(200);
  return RepertoireItem.array().parse(await res.json());
};

const logSession = async (user: TestClient = owner, body: Record<string, unknown> = sessionInput) => {
  const res = await user.send("POST", "/guitar/sessions", body);
  expect(res.status).toBe(201);
  return PracticeSession.parse(await res.json());
};

const listSessions = async (user: TestClient = owner, query = "") => {
  const res = await user.send("GET", `/guitar/sessions${query}`);
  expect(res.status).toBe(200);
  return PracticeSession.array().parse(await res.json());
};

describe("guitar exercises", () => {
  it("POST /guitar/exercises returns 201 with the new exercise", async () => {
    const exercise = await createExercise();
    expect(exercise).toMatchObject(exerciseInput);
    expect(exercise.createdAt).toBeInstanceOf(Date);
  });

  it("trims the name", async () => {
    expect((await createExercise(owner, { name: "  Spider walk \n" })).name).toBe("Spider walk");
  });

  it("GET /guitar/exercises lists the caller's exercises oldest first", async () => {
    const first = await createExercise(owner, { name: "First" });
    tick();
    const second = await createExercise(owner, { name: "Second", kind: "chords" });
    await createExercise(other, { name: "Not mine" });
    expect((await listExercises()).map((e) => e.id)).toEqual([first.id, second.id]);
    expect((await listExercises(other)).map((e) => e.name)).toEqual(["Not mine"]);
  });

  it.each([
    ["empty name", { ...exerciseInput, name: "" }],
    ["81-char name", { ...exerciseInput, name: "a".repeat(81) }],
    ["unknown kind", { ...exerciseInput, kind: "sweep" }],
    ["target 19", { ...exerciseInput, targetBpm: 19 }],
    ["target 301", { ...exerciseInput, targetBpm: 301 }],
    ["fractional target", { ...exerciseInput, targetBpm: 100.5 }],
    ["missing fields", {}],
    ["a non-object body", [exerciseInput]],
    ["malformed JSON", "{not json"],
    ["no body", undefined],
  ])("POST /guitar/exercises with %s returns 400 and creates nothing", async (_label, body) => {
    await expectProblem(await owner.send("POST", "/guitar/exercises", body), 400);
    expect(await listExercises()).toEqual([]);
  });

  it("DELETE /guitar/exercises/:id returns 204 and removes it with its tempo logs", async () => {
    const exercise = await createExercise();
    const kept = await createExercise(owner, { name: "Kept" });
    await logTempo(exercise.id, 80, true);
    const keptLog = await logTempo(kept.id, 90, true);
    const res = await owner.send("DELETE", `/guitar/exercises/${exercise.id}`);
    expect(res.status).toBe(204);
    expect((await listExercises()).map((e) => e.id)).toEqual([kept.id]);
    await expectProblem(await owner.send("GET", `/guitar/exercises/${exercise.id}/tempo`), 404);
    expect((await ctx.db.select().from(tempoLogs)).map((log) => log.id)).toEqual([keptLog.id]);
  });
});

describe("tempo logs", () => {
  it.each([
    ["UTC morning", "2026-11-30T04:00:00.000Z", "2026-11-30"],
    ["one second before IST midnight", "2026-11-30T18:29:59.000Z", "2026-11-30"],
    ["IST midnight", "2026-11-30T18:30:00.000Z", "2026-12-01"],
  ])("POST tempo at %s (%s) logs it on IST day %s", async (_label, now, loggedOn) => {
    const exercise = await createExercise();
    clock = new Date(now);
    const res = await owner.send("POST", `/guitar/exercises/${exercise.id}/tempo`, { bpm: 80, clean: true });
    expect(res.status).toBe(201);
    expect(TempoLog.parse(await res.json())).toMatchObject({ exerciseId: exercise.id, bpm: 80, clean: true, loggedOn });
  });

  it("GET tempo with no logs returns the exercise, no logs and null best and suggested", async () => {
    const exercise = await createExercise();
    expect(await tempoOf(exercise.id)).toEqual({ exercise, logs: [], best: null, suggested: null });
  });

  it("GET tempo returns logs newest first", async () => {
    const exercise = await createExercise();
    const a = await logTempo(exercise.id, 70, true);
    const b = await logTempo(exercise.id, 75, false);
    const c = await logTempo(exercise.id, 72, true);
    expect((await tempoOf(exercise.id)).logs.map((l) => l.id)).toEqual([c.id, b.id, a.id]);
  });

  it.each<[string, [number, boolean][], number, number | null, number | null]>([
    ["three clean at 80", [[80, true], [80, true], [80, true]], 120, 80, 85],
    ["three clean near the target", [[118, true], [118, true], [118, true]], 120, 118, 120],
    ["last unclean", [[80, true], [85, true], [90, false]], 120, 85, 80],
    ["mixed", [[75, true], [80, true]], 120, 80, 80],
    ["only unclean", [[60, false]], 120, null, 55],
  ])("GET tempo after %s returns best %s and suggested", async (_label, logs, targetBpm, best, suggested) => {
    const exercise = await createExercise(owner, { targetBpm });
    for (const [bpm, clean] of logs) await logTempo(exercise.id, bpm, clean);
    const detail = await tempoOf(exercise.id);
    expect(detail.logs).toHaveLength(logs.length);
    expect({ best: detail.best, suggested: detail.suggested }).toEqual({ best, suggested });
  });

  it("another user's logs never affect best or suggested", async () => {
    const mine = await createExercise();
    const theirs = await createExercise(other);
    await logTempo(theirs.id, 200, true, other);
    await logTempo(mine.id, 80, true);
    expect(await tempoOf(mine.id)).toMatchObject({ best: 80, suggested: 80 });
  });

  it.each([
    ["bpm 19", { bpm: 19, clean: true }],
    ["bpm 301", { bpm: 301, clean: true }],
    ["fractional bpm", { bpm: 80.5, clean: true }],
    ["bpm as a string", { bpm: "80", clean: true }],
    ["clean as a string", { bpm: 80, clean: "yes" }],
    ["missing clean", { bpm: 80 }],
    ["a non-object body", [80, true]],
    ["malformed JSON", "{not json"],
  ])("POST tempo with %s returns 400 and logs nothing", async (_label, body) => {
    const exercise = await createExercise();
    await expectProblem(await owner.send("POST", `/guitar/exercises/${exercise.id}/tempo`, body), 400);
    expect((await tempoOf(exercise.id)).logs).toEqual([]);
  });
});

describe("repertoire", () => {
  it("POST /guitar/repertoire returns 201 learning with no tab by default", async () => {
    const res = await owner.send("POST", "/guitar/repertoire", songInput);
    expect(res.status).toBe(201);
    const song = RepertoireItem.parse(await res.json());
    expect(song).toMatchObject({ ...songInput, status: "learning", tabUrl: null });
    expect(song.updatedAt).toBeInstanceOf(Date);
  });

  it("keeps an https tab url and an explicit status", async () => {
    const song = await createSong(owner, { tabUrl: "https://tabs.example.com/blackbird", status: "polishing" });
    expect(song).toMatchObject({ tabUrl: "https://tabs.example.com/blackbird", status: "polishing" });
  });

  it("GET /guitar/repertoire lists only the caller's songs", async () => {
    const song = await createSong();
    await createSong(other, { title: "Not mine" });
    expect(await listSongs()).toEqual([song]);
    expect((await listSongs(other)).map((s) => s.title)).toEqual(["Not mine"]);
  });

  it.each([
    ["status", { status: "performance_ready" }],
    ["title", { title: "Yesterday" }],
    ["artist", { artist: "Paul McCartney" }],
    ["tab url", { tabUrl: "https://tabs.example.com/yesterday" }],
  ])("PATCH /guitar/repertoire/:id updates the %s", async (_label, patch) => {
    const song = await createSong();
    tick();
    const res = await owner.send("PATCH", `/guitar/repertoire/${song.id}`, patch);
    expect(res.status).toBe(200);
    const updated = RepertoireItem.parse(await res.json());
    expect(updated).toMatchObject({ ...song, ...patch, updatedAt: expect.any(Date) });
    expect(updated.updatedAt.getTime()).toBeGreaterThan(song.updatedAt.getTime());
    expect(await listSongs()).toEqual([updated]);
  });

  it("PATCH with a null tab url clears it", async () => {
    const song = await createSong(owner, { tabUrl: "https://tabs.example.com/blackbird" });
    const res = await owner.send("PATCH", `/guitar/repertoire/${song.id}`, { tabUrl: null });
    expect(res.status).toBe(200);
    expect(RepertoireItem.parse(await res.json()).tabUrl).toBeNull();
  });

  it.each([
    ["POST", "an http tab url", { ...songInput, tabUrl: "http://tabs.example.com/blackbird" }],
    ["POST", "a javascript tab url", { ...songInput, tabUrl: "javascript:alert(1)" }],
    ["POST", "an empty title", { ...songInput, title: "" }],
    ["POST", "a 121-char title", { ...songInput, title: "a".repeat(121) }],
    ["POST", "an unknown status", { ...songInput, status: "mastered" }],
    ["POST", "malformed JSON", "{not json"],
    ["PATCH", "an http tab url", { tabUrl: "http://tabs.example.com/blackbird" }],
    ["PATCH", "a javascript tab url", { tabUrl: "javascript:alert(1)" }],
    ["PATCH", "an unknown status", { status: "mastered" }],
    ["PATCH", "an empty title", { title: "" }],
    ["PATCH", "malformed JSON", "{not json"],
  ])("%s with %s returns 400 and changes nothing", async (method, _label, body) => {
    const song = await createSong();
    const path = method === "POST" ? "/guitar/repertoire" : `/guitar/repertoire/${song.id}`;
    await expectProblem(await owner.send(method, path, body), 400);
    expect(await listSongs()).toEqual([song]);
  });

  it("DELETE /guitar/repertoire/:id returns 204 and removes it", async () => {
    const song = await createSong();
    const kept = await createSong(owner, { title: "Kept" });
    expect((await owner.send("DELETE", `/guitar/repertoire/${song.id}`)).status).toBe(204);
    expect(await listSongs()).toEqual([kept]);
  });
});

describe("practice sessions", () => {
  it.each([
    ["UTC morning", "2026-11-30T04:00:00.000Z", "2026-11-30"],
    ["IST midnight", "2026-11-30T18:30:00.000Z", "2026-12-01"],
  ])("POST /guitar/sessions at %s returns 201 logged on IST day %s", async (_label, now, loggedOn) => {
    clock = new Date(now);
    const res = await owner.send("POST", "/guitar/sessions", sessionInput);
    expect(res.status).toBe(201);
    expect(PracticeSession.parse(await res.json())).toMatchObject({ ...sessionInput, loggedOn });
  });

  it("defaults the note to empty", async () => {
    expect((await logSession(owner, { minutes: 10 })).note).toBe("");
  });

  it("GET /guitar/sessions lists the caller's sessions newest first", async () => {
    const first = await logSession();
    clock = new Date("2026-12-01T04:00:00.000Z");
    const second = await logSession(owner, { minutes: 40 });
    await logSession(other);
    expect((await listSessions()).map((s) => s.id)).toEqual([second.id, first.id]);
    expect(await listSessions(other)).toHaveLength(1);
  });

  it.each([
    ["?from=2026-11-30&to=2026-11-30", ["2026-11-30"]],
    ["?from=2026-12-01&to=2026-12-02", ["2026-12-02", "2026-12-01"]],
    ["?from=2026-12-01", ["2026-12-02", "2026-12-01"]],
    ["?to=2026-11-30", ["2026-11-30"]],
    ["?from=2026-12-03&to=2026-12-09", []],
    ["", ["2026-12-02", "2026-12-01", "2026-11-30"]],
  ])("GET /guitar/sessions%s filters by IST day inclusive", async (query, days) => {
    for (const day of ["2026-11-30", "2026-12-01", "2026-12-02"]) {
      clock = new Date(`${day}T04:00:00.000Z`);
      await logSession();
    }
    expect((await listSessions(owner, query)).map((s) => s.loggedOn)).toEqual(days);
  });

  it.each([
    ["POST", "/guitar/sessions", { minutes: 0 }],
    ["POST", "/guitar/sessions", { minutes: 601 }],
    ["POST", "/guitar/sessions", { minutes: 2.5 }],
    ["POST", "/guitar/sessions", { minutes: 25, note: "a".repeat(501) }],
    ["POST", "/guitar/sessions", {}],
    ["POST", "/guitar/sessions", "{not json"],
    ["GET", "/guitar/sessions?from=2026-12-01&to=2026-11-30", undefined],
    ["GET", "/guitar/sessions?from=2026-02-30", undefined],
    ["GET", "/guitar/sessions?to=tomorrow", undefined],
  ])("%s %s with bad input returns 400", async (method, path, body) => {
    await expectProblem(await owner.send(method, path, body), 400);
    expect(await listSessions()).toEqual([]);
  });
});

describe("guitar routes: missing ids", () => {
  it.each([
    ["DELETE", "/guitar/exercises/:id", undefined],
    ["GET", "/guitar/exercises/:id/tempo", undefined],
    ["POST", "/guitar/exercises/:id/tempo", { bpm: 80, clean: true }],
    ["PATCH", "/guitar/repertoire/:id", { status: "polishing" }],
    ["DELETE", "/guitar/repertoire/:id", undefined],
  ])("%s %s returns 404 for a missing or malformed id", async (method, path, body) => {
    for (const id of [MISSING_ID, "not-a-uuid"]) {
      await expectProblem(await owner.send(method, path.replace(":id", id), body), 404);
    }
  });
});

type Actor = "anonymous" | "forged" | "other" | "owner";
type Ids = { exerciseId: string; songId: string };

const routes = [
  { route: "GET /guitar/exercises", method: "GET", path: () => "/guitar/exercises", body: undefined, other: 200, owner: 200 },
  { route: "POST /guitar/exercises", method: "POST", path: () => "/guitar/exercises", body: exerciseInput, other: 201, owner: 201 },
  { route: "DELETE /guitar/exercises/:id", method: "DELETE", path: ({ exerciseId }: Ids) => `/guitar/exercises/${exerciseId}`, body: undefined, other: 404, owner: 204 },
  { route: "GET /guitar/exercises/:id/tempo", method: "GET", path: ({ exerciseId }: Ids) => `/guitar/exercises/${exerciseId}/tempo`, body: undefined, other: 404, owner: 200 },
  { route: "POST /guitar/exercises/:id/tempo", method: "POST", path: ({ exerciseId }: Ids) => `/guitar/exercises/${exerciseId}/tempo`, body: { bpm: 80, clean: true }, other: 404, owner: 201 },
  { route: "GET /guitar/repertoire", method: "GET", path: () => "/guitar/repertoire", body: undefined, other: 200, owner: 200 },
  { route: "POST /guitar/repertoire", method: "POST", path: () => "/guitar/repertoire", body: songInput, other: 201, owner: 201 },
  { route: "PATCH /guitar/repertoire/:id", method: "PATCH", path: ({ songId }: Ids) => `/guitar/repertoire/${songId}`, body: { title: "Hijacked" }, other: 404, owner: 200 },
  { route: "DELETE /guitar/repertoire/:id", method: "DELETE", path: ({ songId }: Ids) => `/guitar/repertoire/${songId}`, body: undefined, other: 404, owner: 204 },
  { route: "GET /guitar/sessions", method: "GET", path: () => "/guitar/sessions", body: undefined, other: 200, owner: 200 },
  { route: "POST /guitar/sessions", method: "POST", path: () => "/guitar/sessions", body: sessionInput, other: 201, owner: 201 },
] as const;

const actors: Actor[] = ["anonymous", "forged", "other", "owner"];

describe("guitar authz matrix", () => {
  it.each(
    routes.flatMap((row) =>
      actors.map((actor) => ({ ...row, actor, expected: actor === "anonymous" || actor === "forged" ? 401 : row[actor] })),
    ),
  )("$route as $actor returns $expected", async ({ method, path, body, actor, expected }) => {
    const exercise = await createExercise();
    const log = await logTempo(exercise.id, 80, true);
    const song = await createSong();
    const session = await logSession();
    const ids = { exerciseId: exercise.id, songId: song.id };
    const caller = actor === "owner" ? owner : actor === "other" ? other : ctx.client();
    const forged = actor === "forged" ? { cookie: "better-auth.session_token=forged.value" } : {};
    const res = await caller.send(method, path(ids), body, forged);
    if (expected >= 400) await expectProblem(res, expected);
    else expect(res.status).toBe(expected);
    if (actor !== "owner") {
      expect(await listExercises()).toEqual([exercise]);
      expect((await tempoOf(exercise.id)).logs).toEqual([log]);
      expect(await listSongs()).toEqual([song]);
      expect(await listSessions()).toEqual([session]);
    }
    if (actor === "other" && expected === 200 && method === "GET") {
      expect(await res.json()).toEqual([]);
    }
  });
});
