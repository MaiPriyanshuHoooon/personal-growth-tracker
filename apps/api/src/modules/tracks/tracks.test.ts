import { beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { Track, type TrackCreate } from "@pgt/contracts";
import { createTestDb } from "../../db/test-db";
import { metricDefinitions, users } from "../../db/schema";
import { createTracksService } from "./index";

const ALICE = "user-alice";
const BOB = "user-bob";
const MISSING_ID = "00000000-0000-4000-8000-000000000000";

const courseInput: TrackCreate = { name: "Rust course", template: "course", color: "azure" };

type Db = Awaited<ReturnType<typeof createTestDb>>;
let db: Db;
let tracks: ReturnType<typeof createTracksService>;

beforeEach(async () => {
  db = await createTestDb();
  await db.insert(users).values([
    { id: ALICE, name: "Alice", email: "alice@example.com" },
    { id: BOB, name: "Bob", email: "bob@example.com" },
  ]);
  tracks = createTracksService(db);
});

const metricsOf = (trackId: string) =>
  db
    .select({ key: metricDefinitions.key, type: metricDefinitions.type, unit: metricDefinitions.unit, userId: metricDefinitions.userId })
    .from(metricDefinitions)
    .where(eq(metricDefinitions.trackId, trackId));

describe("tracks repo: happy path", () => {
  it("createTrack returns a valid Track owned by the caller", async () => {
    const track = await tracks.createTrack(ALICE, courseInput);
    expect(() => Track.parse(track)).not.toThrow();
    expect(track).toMatchObject({ name: "Rust course", template: "course", color: "azure", parentId: null });
    expect(track.id).toMatch(/^[0-9a-f-]{36}$/);
  });

  it("listTracks returns only the caller's tracks", async () => {
    const a = await tracks.createTrack(ALICE, courseInput);
    const b = await tracks.createTrack(ALICE, { name: "Guitar", template: "skill", color: "ember" });
    await tracks.createTrack(BOB, { name: "Bob's habit", template: "habit", color: "violet" });
    const list = await tracks.listTracks(ALICE);
    expect(list.map((t) => t.id).sort()).toEqual([a.id, b.id].sort());
  });

  it("getTrack returns the caller's track", async () => {
    const created = await tracks.createTrack(ALICE, courseInput);
    expect(await tracks.getTrack(ALICE, created.id)).toEqual(created);
  });

  it.each([
    ["name", { name: "Renamed" }],
    ["color", { color: "crimson" }],
    ["name and color", { name: "Both", color: "spruce" }],
  ] as const)("updateTrack changes %s and persists", async (_label, patch) => {
    const created = await tracks.createTrack(ALICE, courseInput);
    const updated = await tracks.updateTrack(ALICE, created.id, patch);
    expect(updated).toMatchObject({ ...created, ...patch, updatedAt: expect.anything() });
    expect(await tracks.getTrack(ALICE, created.id)).toMatchObject(patch);
  });

  it("deleteTrack removes the track and its metric definitions", async () => {
    const created = await tracks.createTrack(ALICE, courseInput);
    expect(await tracks.deleteTrack(ALICE, created.id)).toBe(true);
    expect(await tracks.getTrack(ALICE, created.id)).toBeNull();
    expect(await metricsOf(created.id)).toEqual([]);
    expect(await tracks.deleteTrack(ALICE, created.id)).toBe(false);
  });

  it("createTrack accepts a parent the caller owns", async () => {
    const parent = await tracks.createTrack(ALICE, courseInput);
    const child = await tracks.createTrack(ALICE, { name: "Chapter 1", template: "blank", color: "azure", parentId: parent.id });
    expect(child.parentId).toBe(parent.id);
  });
});

describe("tracks repo: edge cases", () => {
  it.each([
    ["a missing id", MISSING_ID],
    ["a malformed id", "not-a-uuid"],
  ])("getTrack/updateTrack/deleteTrack with %s return null/null/false", async (_label, id) => {
    expect(await tracks.getTrack(ALICE, id)).toBeNull();
    expect(await tracks.updateTrack(ALICE, id, { name: "x" })).toBeNull();
    expect(await tracks.deleteTrack(ALICE, id)).toBe(false);
  });

  it("listTracks returns an empty array for a user with no tracks", async () => {
    expect(await tracks.listTracks(ALICE)).toEqual([]);
  });

  it.each([
    ["empty name", { ...courseInput, name: "" }],
    ["name too long", { ...courseInput, name: "a".repeat(81) }],
    ["bad template", { ...courseInput, template: "diet" }],
    ["bad color", { ...courseInput, color: "pink" }],
  ])("createTrack rejects %s", async (_label, input) => {
    await expect(tracks.createTrack(ALICE, input as TrackCreate)).rejects.toThrow();
    expect(await tracks.listTracks(ALICE)).toEqual([]);
  });

  it.each([
    ["empty name", { name: "" }],
    ["bad color", { color: "pink" }],
  ])("updateTrack rejects %s", async (_label, patch) => {
    const created = await tracks.createTrack(ALICE, courseInput);
    await expect(tracks.updateTrack(ALICE, created.id, patch as never)).rejects.toThrow();
    expect(await tracks.getTrack(ALICE, created.id)).toEqual(created);
  });
});

describe("tracks repo: template seeds metric definitions", () => {
  const time = { key: "time", type: "duration", unit: "minutes" };
  it.each([
    ["course", [time, { key: "lessons", type: "count", unit: "lessons" }]],
    ["skill", [time, { key: "rating", type: "rating", unit: null }]],
    ["habit", [{ key: "done", type: "boolean", unit: null }]],
    ["reading", [{ key: "pages", type: "count", unit: "pages" }]],
    ["project", [time]],
    ["blank", []],
  ] as const)("%s seeds %j", async (template, expected) => {
    const track = await tracks.createTrack(ALICE, { name: template, template, color: "azure" });
    const metrics = await metricsOf(track.id);
    const byKey = (a: { key: string }, b: { key: string }) => a.key.localeCompare(b.key);
    expect(metrics.map(({ key, type, unit }) => ({ key, type, unit })).sort(byKey)).toEqual([...expected].sort(byKey));
    expect(metrics.every((m) => m.userId === ALICE)).toBe(true);
  });
});

describe("tracks repo: cross-user isolation", () => {
  it.each([
    ["getTrack", (id: string) => tracks.getTrack(BOB, id), null],
    ["updateTrack", (id: string) => tracks.updateTrack(BOB, id, { name: "hijacked" }), null],
    ["deleteTrack", (id: string) => tracks.deleteTrack(BOB, id), false],
    ["listTracks", () => tracks.listTracks(BOB), []],
  ] as const)("user B %s on user A's track returns %j and leaves it intact", async (_op, act, expected) => {
    const aliceTrack = await tracks.createTrack(ALICE, courseInput);
    expect(await act(aliceTrack.id)).toEqual(expected);
    expect(await tracks.getTrack(ALICE, aliceTrack.id)).toEqual(aliceTrack);
    expect(await metricsOf(aliceTrack.id)).toHaveLength(2);
  });

  it("user B cannot nest a track under user A's track", async () => {
    const aliceTrack = await tracks.createTrack(ALICE, courseInput);
    await expect(
      tracks.createTrack(BOB, { name: "Sneaky", template: "blank", color: "azure", parentId: aliceTrack.id }),
    ).rejects.toThrow();
    expect(await tracks.listTracks(BOB)).toEqual([]);
  });

  it("user B cannot re-parent their track under user A's track", async () => {
    const aliceTrack = await tracks.createTrack(ALICE, courseInput);
    const bobTrack = await tracks.createTrack(BOB, { name: "Bob's", template: "blank", color: "azure" });
    await expect(tracks.updateTrack(BOB, bobTrack.id, { parentId: aliceTrack.id })).rejects.toThrow();
    expect((await tracks.getTrack(BOB, bobTrack.id))?.parentId).toBeNull();
  });
});
