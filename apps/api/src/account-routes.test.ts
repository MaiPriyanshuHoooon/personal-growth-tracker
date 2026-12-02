import { beforeEach, describe, expect, it } from "vitest";
import { eq, sql } from "drizzle-orm";
import { ExportResponse } from "@pgt/contracts";
import * as s from "./db/schema";
import { createTestApp, expectProblem, PASSWORD, type TestClient } from "./http-client.fixture";

const OWNER_EMAIL = "owner@example.com";
const OTHER_EMAIL = "other@example.com";

let clock: Date;
let ctx: Awaited<ReturnType<typeof createTestApp>>;
let owner: TestClient;
let other: TestClient;
let ownerId: string;
let otherId: string;
let ownerIds: Record<string, string>;
let otherIds: Record<string, string>;

const userIdOf = async (user: TestClient) => ((await (await user.send("GET", "/auth/get-session")).json()) as { user: { id: string } }).user.id;

const seed = async (userId: string, tag: string) => {
  const db = ctx.db;
  const [track] = await db.insert(s.tracks).values({ userId, name: `${tag}-track`, template: "course", color: "spruce" }).returning();
  const [metric] = await db.insert(s.metricDefinitions).values({ userId, trackId: track!.id, key: "time", label: `${tag}-metric`, type: "duration", unit: "minutes" }).returning();
  const [plan] = await db.insert(s.plans).values({ userId, name: `${tag}-plan`, startDate: "2026-11-01", endDate: "2027-02-01", dailyCapacityMin: 120 }).returning();
  const [phase] = await db
    .insert(s.phases)
    .values({ userId, planId: plan!.id, number: 1, name: `${tag}-phase`, startDate: "2026-11-01", endDate: "2026-12-01", targets: `${tag}-targets`, checkpoint: `${tag}-checkpoint` })
    .returning();
  const [week] = await db.insert(s.planWeeks).values({ userId, planId: plan!.id, phaseId: phase!.id, weekNo: 1, startDate: "2026-11-02", topics: `${tag}-topics` }).returning();
  const [restDay] = await db.insert(s.restDays).values({ userId, date: "2026-11-29" }).returning();
  const [task] = await db
    .insert(s.tasks)
    .values({ userId, trackId: track!.id, planWeekId: week!.id, plannedDate: "2026-11-30", minutes: 30, title: `${tag}-task`, detail: `${tag}-detail`, position: 0 })
    .returning();
  const [card] = await db.insert(s.cards).values({ userId, topic: `${tag}-topic`, front: `${tag}-front`, back: `${tag}-back`, step: 0, dueOn: "2026-12-01" }).returning();
  const [reviewLog] = await db.insert(s.reviewLogs).values({ userId, cardId: card!.id, grade: "pass", reviewedOn: "2026-11-30" }).returning();
  const [gap] = await db.insert(s.gapItems).values({ userId, topic: `${tag}-gap`, note: `${tag}-note` }).returning();
  const [interview] = await db.insert(s.mockSessions).values({ userId, roundType: "dsa", week: 1 }).returning();
  const [interviewMessage] = await db.insert(s.mockMessages).values({ userId, sessionId: interview!.id, role: "user", text: `${tag}-interview-text` }).returning();
  const [agentRun] = await db.insert(s.agentRuns).values({ userId, agent: "interviewer", tokensIn: 10, tokensOut: 5, model: "gemini-2.5-flash", status: "ok" }).returning();
  const [proposal] = await db.insert(s.proposals).values({ userId, sourceSessionId: interview!.id, kind: "cards", payload: { note: `${tag}-proposal` } }).returning();
  const [exercise] = await db.insert(s.guitarExercises).values({ userId, name: `${tag}-exercise`, kind: "rhythm", targetBpm: 120 }).returning();
  const [tempoLog] = await db.insert(s.tempoLogs).values({ userId, exerciseId: exercise!.id, bpm: 90, clean: true, loggedOn: "2026-11-30" }).returning();
  const [repertoire] = await db.insert(s.repertoireItems).values({ userId, title: `${tag}-song`, artist: `${tag}-artist`, status: "learning" }).returning();
  const [practice] = await db.insert(s.practiceSessions).values({ userId, minutes: 20, note: `${tag}-practice`, loggedOn: "2026-11-30" }).returning();
  const [coachMessage] = await db.insert(s.coachMessages).values({ userId, agent: "guitar_coach", role: "user", text: `${tag}-coach-text` }).returning();
  const [application] = await db.insert(s.applications).values({ userId, company: `${tag}-company`, role: `${tag}-role`, stage: "applied", notes: `${tag}-app-notes`, position: 0 }).returning();
  const [conversation] = await db.insert(s.conversations).values({ userId, title: `${tag}-conversation` }).returning();
  const [chatMessage] = await db.insert(s.chatMessages).values({ userId, conversationId: conversation!.id, role: "user", text: `${tag}-chat-text` }).returning();
  await db.insert(s.passkey).values({
    id: `${tag}-passkey-row`,
    name: `${tag}-laptop`,
    publicKey: `${tag}-PASSKEY-PUBLIC-KEY`,
    userId,
    credentialID: `${tag}-PASSKEY-CREDENTIAL-ID`,
    counter: 0,
    deviceType: "singleDevice",
    backedUp: false,
  });
  await db.insert(s.twoFactor).values({ id: `${tag}-2fa-row`, secret: `${tag}-TOTP-SECRET`, backupCodes: `${tag}-BACKUP-CODES`, userId });
  return {
    tracks: track!.id,
    metrics: metric!.id,
    tasks: task!.id,
    restDays: restDay!.id,
    plans: plan!.id,
    phases: phase!.id,
    weeks: week!.id,
    cards: card!.id,
    reviewLogs: reviewLog!.id,
    gaps: gap!.id,
    interviews: interview!.id,
    interviewMessages: interviewMessage!.id,
    proposals: proposal!.id,
    agentRuns: agentRun!.id,
    coachMessages: coachMessage!.id,
    applications: application!.id,
    conversations: conversation!.id,
    chatMessages: chatMessage!.id,
    "guitar.exercises": exercise!.id,
    "guitar.tempoLogs": tempoLog!.id,
    "guitar.repertoire": repertoire!.id,
    "guitar.sessions": practice!.id,
  };
};

const SECTIONS = [
  "tracks",
  "metrics",
  "tasks",
  "restDays",
  "plans",
  "phases",
  "weeks",
  "cards",
  "reviewLogs",
  "gaps",
  "interviews",
  "interviewMessages",
  "proposals",
  "agentRuns",
  "coachMessages",
  "applications",
  "conversations",
  "chatMessages",
  "guitar.exercises",
  "guitar.tempoLogs",
  "guitar.repertoire",
  "guitar.sessions",
] as const;

const sectionOf = (body: Record<string, unknown>, path: string) =>
  path.split(".").reduce<unknown>((value, key) => (value as Record<string, unknown> | undefined)?.[key], body) as { id: string }[];

const rowsOf = async <T>(query: ReturnType<typeof sql>) => (await ctx.db.execute(query)) as unknown as { rows: T[] };

const userTables = async () =>
  (
    await rowsOf<{ table_name: string }>(
      sql`select table_name from information_schema.columns where table_schema = 'public' and column_name = 'user_id' order by table_name`,
    )
  ).rows.map((row) => row.table_name);

const countFor = async (table: string, userId: string) =>
  Number((await rowsOf<{ n: number }>(sql`select count(*)::int as n from ${sql.identifier(table)} where user_id = ${userId}`)).rows[0]!.n);

const countsFor = async (userId: string) => {
  const counts: Record<string, number> = {};
  for (const table of await userTables()) counts[table] = await countFor(table, userId);
  counts.users = (await ctx.db.select().from(s.users).where(eq(s.users.id, userId))).length;
  return counts;
};

const exportText = async (user: TestClient = owner) => {
  const res = await user.send("GET", "/export");
  expect(res.status).toBe(200);
  return res;
};

const exportBody = async () => JSON.parse(await (await exportText()).text()) as Record<string, unknown>;

beforeEach(async () => {
  clock = new Date("2026-11-30T04:00:00.000Z");
  ctx = await createTestApp({ now: () => clock });
  owner = await ctx.signedUp(OWNER_EMAIL);
  other = await ctx.signedUp(OTHER_EMAIL);
  ownerId = await userIdOf(owner);
  otherId = await userIdOf(other);
  ownerIds = await seed(ownerId, "OWNER");
  otherIds = await seed(otherId, "OTHER");
});

describe("account: auth required", () => {
  it.each([
    ["GET", "/export", undefined],
    ["DELETE", "/account", { confirm: OWNER_EMAIL }],
  ])("%s %s without a session returns 401", async (method, path, body) => {
    await expectProblem(await ctx.client().send(method, path, body), 401);
    expect(await countsFor(ownerId)).toMatchObject({ users: 1, tracks: 1 });
  });
});

describe("GET /export", () => {
  it("is a no-store JSON attachment named for today", async () => {
    const res = await exportText();
    expect(res.headers.get("content-type")).toContain("application/json");
    expect(res.headers.get("content-disposition")).toBe('attachment; filename="growth-export-2026-11-30.json"');
    expect(res.headers.get("cache-control")).toBe("no-store");
  });

  it("matches the ExportResponse contract with the caller's profile", async () => {
    const parsed = ExportResponse.parse(await exportBody());
    expect(parsed.exportedAt).toEqual(clock);
    expect(parsed.user).toEqual({ email: OWNER_EMAIL, name: "owner", createdAt: expect.any(Date) });
  });

  it.each(SECTIONS)("%s holds exactly the caller's row", async (section) => {
    const rows = sectionOf(await exportBody(), section);
    expect(rows.map((row) => row.id)).toEqual([ownerIds[section]]);
  });

  it.each([
    ["tasks", "title", "OWNER-task"],
    ["cards", "front", "OWNER-front"],
    ["interviewMessages", "text", "OWNER-interview-text"],
    ["chatMessages", "text", "OWNER-chat-text"],
    ["applications", "notes", "OWNER-app-notes"],
    ["guitar.sessions", "note", "OWNER-practice"],
  ])("%s rows carry their content (%s)", async (section, field, value) => {
    expect(sectionOf(await exportBody(), section)[0]).toMatchObject({ [field]: value });
  });

  it("contains nothing belonging to another user", async () => {
    const text = await (await exportText()).text();
    expect(text).not.toContain("OTHER");
    expect(text).not.toContain(OTHER_EMAIL);
    expect(text).not.toContain(otherId);
    for (const id of Object.values(otherIds)) expect(text).not.toContain(id);
  });

  it("the other user's export holds only their rows", async () => {
    const text = await (await exportText(other)).text();
    expect(text).not.toContain("OWNER");
    expect(text).not.toContain(ownerId);
    for (const id of Object.values(ownerIds)) expect(text).not.toContain(id);
  });

  it("never includes secrets", async () => {
    const [account] = await ctx.db.select().from(s.account).where(eq(s.account.userId, ownerId));
    const sessions = await ctx.db.select().from(s.session).where(eq(s.session.userId, ownerId));
    const text = await (await exportText()).text();
    expect(account!.password).toBeTruthy();
    expect(sessions.length).toBeGreaterThan(0);
    const secrets = [
      account!.password!,
      account!.id,
      ...sessions.flatMap((row) => [row.token, row.id]),
      "OWNER-PASSKEY-PUBLIC-KEY",
      "OWNER-PASSKEY-CREDENTIAL-ID",
      "OWNER-TOTP-SECRET",
      "OWNER-BACKUP-CODES",
      PASSWORD,
    ];
    for (const secret of secrets) expect(text).not.toContain(secret);
    expect(text).not.toMatch(/"(password|passwordHash|token|secret|backupCodes|publicKey|credentialID|accessToken|refreshToken|idToken)"/);
  });
});

describe("DELETE /account", () => {
  it.each([
    ["no body", undefined],
    ["not json", "not json"],
    ["empty object", {}],
    ["empty confirm", { confirm: "" }],
    ["numeric confirm", { confirm: 5 }],
    ["wrong email", { confirm: "wrong@example.com" }],
    ["the other user's email", { confirm: OTHER_EMAIL }],
    ["email with trailing text", { confirm: `${OWNER_EMAIL}x` }],
  ])("with %s returns 400 and deletes nothing", async (_label, body) => {
    const before = { owner: await countsFor(ownerId), other: await countsFor(otherId) };
    await expectProblem(await owner.send("DELETE", "/account", body), 400);
    expect({ owner: await countsFor(ownerId), other: await countsFor(otherId) }).toEqual(before);
    expect((await owner.send("GET", "/tracks")).status).toBe(200);
  });

  it("seeds a row for the owner in every user table", async () => {
    const counts = await countsFor(ownerId);
    for (const [table, n] of Object.entries(counts)) expect([table, n > 0]).toEqual([table, true]);
  });

  it("with the caller's email returns 204 and removes every row of theirs", async () => {
    const otherBefore = await countsFor(otherId);
    const res = await owner.send("DELETE", "/account", { confirm: OWNER_EMAIL });
    expect(res.status).toBe(204);
    const after = await countsFor(ownerId);
    expect(after).toEqual(Object.fromEntries(Object.keys(after).map((table) => [table, 0])));
    expect(await countsFor(otherId)).toEqual(otherBefore);
  });

  it.each([
    ["GET", "/tracks"],
    ["GET", "/export"],
    ["DELETE", "/account"],
  ])("the old session cookie then gets 401 on %s %s", async (method, path) => {
    const staleCookie = owner.cookieHeader();
    expect((await owner.send("DELETE", "/account", { confirm: OWNER_EMAIL })).status).toBe(204);
    const replay = ctx.client();
    const res = await replay.send(method, path, method === "DELETE" ? { confirm: OWNER_EMAIL } : undefined, { cookie: staleCookie });
    await expectProblem(res, 401);
  });

  it("the deleted credentials no longer sign in and the other user still works", async () => {
    expect((await owner.send("DELETE", "/account", { confirm: OWNER_EMAIL })).status).toBe(204);
    expect((await ctx.client().signIn(OWNER_EMAIL)).status).not.toBe(200);
    expect((await other.send("GET", "/tracks")).status).toBe(200);
    const text = await (await exportText(other)).text();
    for (const id of Object.values(otherIds)) expect(text).toContain(id);
  });
});
