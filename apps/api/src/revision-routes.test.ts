import { beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { Card, DueResponse, GapItem } from "@pgt/contracts";
import { cards, reviewLogs } from "./db/schema";
import { createTestApp, expectProblem, type TestClient } from "./http-client.fixture";

const MISSING_ID = "00000000-0000-4000-8000-000000000000";
const DAY = "2026-11-30";
const cardInput = { topic: "Graphs", front: "When is BFS optimal?", back: "Unweighted shortest paths" };
const gapInput = { topic: "Union find", note: "Forgot path compression" };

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

const at = (isoDate: string) => {
  clock = new Date(`${isoDate}T04:00:00.000Z`);
};

const createCard = async (user: TestClient = owner, overrides: Record<string, unknown> = {}) => {
  const res = await user.send("POST", "/cards", { ...cardInput, ...overrides });
  expect(res.status).toBe(201);
  return Card.parse(await res.json());
};

const createGap = async (user: TestClient = owner, overrides: Record<string, unknown> = {}) => {
  const res = await user.send("POST", "/gaps", { ...gapInput, ...overrides });
  expect(res.status).toBe(201);
  return GapItem.parse(await res.json());
};

const review = async (id: string, grade: "pass" | "miss", user: TestClient = owner) => {
  const res = await user.send("POST", `/cards/${id}/review`, { grade });
  expect(res.status).toBe(200);
  expect(res.headers.get("content-type")).toContain("application/json");
  return Card.parse(await res.json());
};

const dueOf = async (user: TestClient, query = `?date=${DAY}`) => {
  const res = await user.send("GET", `/revision/due${query}`);
  expect(res.status).toBe(200);
  expect(res.headers.get("content-type")).toContain("application/json");
  return DueResponse.parse(await res.json());
};

const listCards = async (user: TestClient = owner) => {
  const res = await user.send("GET", "/cards");
  expect(res.status).toBe(200);
  return Card.array().parse(await res.json());
};

const listGaps = async (user: TestClient = owner) => {
  const res = await user.send("GET", "/gaps");
  expect(res.status).toBe(200);
  return GapItem.array().parse(await res.json());
};

const makeMonthly = (id: string, dueOn: string) => ctx.db.update(cards).set({ step: 4, pool: "monthly", dueOn }).where(eq(cards.id, id));
const setDue = (id: string, dueOn: string) => ctx.db.update(cards).set({ dueOn }).where(eq(cards.id, id));

describe("cards: create and list", () => {
  it("POST /cards returns 201 with a new card due tomorrow at step 0", async () => {
    const res = await owner.send("POST", "/cards", cardInput);
    expect(res.status).toBe(201);
    expect(res.headers.get("content-type")).toContain("application/json");
    expect(Card.parse(await res.json())).toMatchObject({
      ...cardInput,
      step: 0,
      dueOn: "2026-12-01",
      pool: "active",
      source: "manual",
      resolveFromBlank: false,
    });
  });

  it.each([
    ["UTC morning", "2026-11-30T04:00:00.000Z", "2026-12-01"],
    ["one second before IST midnight", "2026-11-30T18:29:59.000Z", "2026-12-01"],
    ["IST midnight", "2026-11-30T18:30:00.000Z", "2026-12-02"],
  ])("POST /cards schedules from IST today: %s at %s -> due %s", async (_label, now, dueOn) => {
    clock = new Date(now);
    expect((await createCard()).dueOn).toBe(dueOn);
  });

  it("POST /cards keeps an explicit source", async () => {
    expect((await createCard(owner, { source: "mock" })).source).toBe("mock");
  });

  it("GET /cards lists the caller's cards by dueOn", async () => {
    const late = await createCard(owner, { front: "Late" });
    const early = await createCard(owner, { front: "Early" });
    await setDue(late.id, "2026-12-20");
    await setDue(early.id, "2026-12-03");
    expect((await listCards()).map((c) => c.front)).toEqual(["Early", "Late"]);
    expect(await listCards(other)).toEqual([]);
  });
});

describe("GET /revision/due", () => {
  it.each([
    ["the day before", "2026-11-30", false],
    ["the due day", "2026-12-01", true],
    ["a later day", "2026-12-09", true],
  ])("on %s (%s) includes the new card: %s", async (_label, date, included) => {
    const card = await createCard();
    const due = await dueOf(owner, `?date=${date}`);
    expect(due.date).toBe(date);
    expect(due.due.map((c) => c.id).includes(card.id)).toBe(included);
  });

  it.each([
    ["UTC morning", "2026-11-30T04:00:00.000Z", "2026-11-30", false],
    ["IST midnight", "2026-11-30T18:30:00.000Z", "2026-12-01", true],
  ])("without a date uses IST today: %s at %s -> %s", async (_label, now, expected, included) => {
    const card = await createCard();
    clock = new Date(now);
    const due = await dueOf(owner, "");
    expect(due.date).toBe(expected);
    expect(due.due.map((c) => c.id).includes(card.id)).toBe(included);
  });

  it("lists due active cards oldest first", async () => {
    const a = await createCard(owner, { front: "A" });
    const b = await createCard(owner, { front: "B" });
    const c = await createCard(owner, { front: "C" });
    await setDue(a.id, "2026-12-03");
    await setDue(b.id, "2026-11-28");
    await setDue(c.id, "2026-12-01");
    expect((await dueOf(owner, "?date=2026-12-05")).due.map((x) => x.front)).toEqual(["B", "C", "A"]);
  });

  it("puts a due monthly card in cumulative, not in due", async () => {
    const card = await createCard();
    await makeMonthly(card.id, "2026-12-06");
    const due = await dueOf(owner, "?date=2026-12-06");
    expect(due.due).toEqual([]);
    expect(due.cumulative.map((c) => c.id)).toEqual([card.id]);
    expect(due.cumulative[0]).toMatchObject({ pool: "monthly", step: 4, resolveFromBlank: false });
  });

  it("leaves a monthly card out of cumulative before its due date", async () => {
    const card = await createCard();
    await makeMonthly(card.id, "2026-12-06");
    expect((await dueOf(owner, "?date=2026-12-05")).cumulative).toEqual([]);
  });

  it("caps cumulative at 5 distinct topics and is stable for the same date", async () => {
    for (let i = 0; i < 8; i += 1) {
      const card = await createCard(owner, { topic: `Topic ${i % 6}`, front: `Q${i}` });
      await makeMonthly(card.id, "2026-12-06");
    }
    const first = await dueOf(owner, "?date=2026-12-06");
    expect(first.cumulative).toHaveLength(5);
    expect(new Set(first.cumulative.map((c) => c.topic)).size).toBe(5);
    const second = await dueOf(owner, "?date=2026-12-06");
    expect(second.cumulative.map((c) => c.id)).toEqual(first.cumulative.map((c) => c.id));
  });

  it("upcoming counts active cards for the next 7 days and ignores monthly cards", async () => {
    await createCard(owner, { front: "One" });
    await createCard(owner, { front: "Two" });
    const later = await createCard(owner, { front: "Later" });
    const monthly = await createCard(owner, { front: "Monthly" });
    await setDue(later.id, "2026-12-04");
    await makeMonthly(monthly.id, "2026-12-04");
    const { upcoming } = await dueOf(owner);
    expect(upcoming).toHaveLength(7);
    const dates = upcoming.map((d) => d.date);
    expect(dates).toEqual([...dates].sort());
    expect(new Set(dates).size).toBe(7);
    const countOn = (date: string) => upcoming.find((d) => d.date === date)?.count;
    expect(countOn("2026-12-01")).toBe(2);
    expect(countOn("2026-12-04")).toBe(1);
    expect(upcoming.reduce((sum, d) => sum + d.count, 0)).toBe(3);
  });

  it("never shows another user's cards", async () => {
    const card = await createCard();
    await createCard(owner, { front: "Monthly" }).then((m) => makeMonthly(m.id, "2026-12-01"));
    const due = await dueOf(other, "?date=2026-12-01");
    expect(due.due).toEqual([]);
    expect(due.cumulative).toEqual([]);
    expect(due.upcoming.every((d) => d.count === 0)).toBe(true);
    expect((await dueOf(owner, "?date=2026-12-01")).due.map((c) => c.id)).toEqual([card.id]);
  });

  it.each([["tomorrow"], ["2026-13-01"], ["2026-02-30"], ["30-11-2026"], [""]])("?date=%s returns 400 problem+json", async (date) => {
    await expectProblem(await owner.send("GET", `/revision/due?date=${date}`), 400);
  });
});

describe("POST /cards/:id/review", () => {
  it("pass on the due day moves to step 1 due the following Sunday", async () => {
    const card = await createCard();
    at("2026-12-01");
    expect(await review(card.id, "pass")).toMatchObject({ id: card.id, step: 1, dueOn: "2026-12-06", pool: "active" });
    expect((await dueOf(owner, "?date=2026-12-01")).due).toEqual([]);
    expect((await dueOf(owner, "?date=2026-12-06")).due.map((c) => c.id)).toEqual([card.id]);
  });

  it("walks 1, 3, 7, 21, 45 into the monthly pool and flags re-solve from blank at 21 and 45", async () => {
    const card = await createCard();
    const expected = [
      ["2026-12-01", 1, "2026-12-06", "active", false],
      ["2026-12-06", 2, "2026-12-13", "active", false],
      ["2026-12-13", 3, "2027-01-03", "active", true],
      ["2027-01-03", 4, "2027-02-17", "active", true],
      ["2027-02-17", 4, "2027-03-07", "monthly", false],
      ["2027-03-07", 4, "2027-04-04", "monthly", false],
    ] as const;
    for (const [reviewedOn, step, dueOn, pool, blank] of expected) {
      at(reviewedOn);
      expect(await review(card.id, "pass")).toMatchObject({ step, dueOn, pool, resolveFromBlank: blank });
    }
    const due = await dueOf(owner, "?date=2027-04-04");
    expect(due.due).toEqual([]);
    expect(due.cumulative.map((c) => c.id)).toEqual([card.id]);
  });

  it.each([
    ["step 0", 0, "2026-12-01", "2026-12-02"],
    ["step 2", 2, "2026-12-13", "2026-12-14"],
    ["step 4", 4, "2027-02-17", "2027-02-18"],
  ])("miss from %s resets to step 0 due the next day", async (_label, step, reviewedOn, dueOn) => {
    const card = await createCard();
    await ctx.db.update(cards).set({ step, dueOn: reviewedOn }).where(eq(cards.id, card.id));
    at(reviewedOn);
    expect(await review(card.id, "miss")).toMatchObject({ step: 0, dueOn, pool: "active", resolveFromBlank: false });
  });

  it("miss from the monthly pool returns the card to the active pool", async () => {
    const card = await createCard();
    await makeMonthly(card.id, "2027-03-07");
    at("2027-03-07");
    expect(await review(card.id, "miss")).toMatchObject({ step: 0, dueOn: "2027-03-08", pool: "active" });
    const due = await dueOf(owner, "?date=2027-03-08");
    expect(due.due.map((c) => c.id)).toEqual([card.id]);
    expect(due.cumulative).toEqual([]);
  });

  it("writes one review log per review with the IST reviewed day", async () => {
    const card = await createCard();
    clock = new Date("2026-12-01T18:45:00.000Z");
    await review(card.id, "miss");
    at("2026-12-03");
    await review(card.id, "pass");
    const logs = await ctx.db.select().from(reviewLogs).where(eq(reviewLogs.cardId, card.id));
    expect(logs.map((l) => [l.grade, l.reviewedOn]).sort()).toEqual([
      ["miss", "2026-12-02"],
      ["pass", "2026-12-03"],
    ]);
  });

  it.each([
    ["an unknown grade", { grade: "hard" }],
    ["no grade", {}],
    ["a non-object body", ["pass"]],
    ["malformed JSON", "{not json"],
    ["no body", undefined],
  ])("with %s returns 400 problem+json and leaves the card and logs alone", async (_label, body) => {
    const card = await createCard();
    await expectProblem(await owner.send("POST", `/cards/${card.id}/review`, body), 400);
    expect(await listCards()).toEqual([card]);
    expect(await ctx.db.select().from(reviewLogs)).toEqual([]);
  });
});

describe("PATCH and DELETE /cards/:id", () => {
  it("PATCH updates text and keeps the schedule", async () => {
    const card = await createCard();
    const res = await owner.send("PATCH", `/cards/${card.id}`, { front: "Why BFS?", topic: "BFS" });
    expect(res.status).toBe(200);
    expect(Card.parse(await res.json())).toMatchObject({ id: card.id, front: "Why BFS?", topic: "BFS", back: card.back, step: 0, dueOn: "2026-12-01" });
  });

  it.each([
    ["empty topic", { topic: "" }],
    ["front over 500 chars", { front: "a".repeat(501) }],
    ["back over 2000 chars", { back: "a".repeat(2001) }],
    ["a non-object body", ["x"]],
    ["malformed JSON", "{not json"],
  ])("PATCH with %s returns 400 problem+json", async (_label, body) => {
    const card = await createCard();
    await expectProblem(await owner.send("PATCH", `/cards/${card.id}`, body), 400);
    expect(await listCards()).toEqual([card]);
  });

  it("DELETE returns 204 with no body, removes the card and its logs", async () => {
    const card = await createCard();
    at("2026-12-01");
    await review(card.id, "pass");
    const res = await owner.send("DELETE", `/cards/${card.id}`);
    expect(res.status).toBe(204);
    expect(await res.text()).toBe("");
    expect(await listCards()).toEqual([]);
    expect(await ctx.db.select().from(reviewLogs)).toEqual([]);
    await expectProblem(await owner.send("DELETE", `/cards/${card.id}`), 404);
  });
});

describe("POST /cards validation", () => {
  it.each([
    ["empty topic", { ...cardInput, topic: "" }],
    ["topic over 80 chars", { ...cardInput, topic: "a".repeat(81) }],
    ["empty front", { ...cardInput, front: "" }],
    ["front over 500 chars", { ...cardInput, front: "a".repeat(501) }],
    ["back over 2000 chars", { ...cardInput, back: "a".repeat(2001) }],
    ["unknown source", { ...cardInput, source: "ai" }],
    ["missing fields", {}],
    ["a non-object body", [cardInput]],
    ["malformed JSON", "{not json"],
  ])("with %s returns 400 problem+json and creates nothing", async (_label, body) => {
    await expectProblem(await owner.send("POST", "/cards", body), 400);
    expect(await listCards()).toEqual([]);
  });
});

describe("gaps", () => {
  it("POST /gaps returns 201 with an open gap", async () => {
    const res = await owner.send("POST", "/gaps", gapInput);
    expect(res.status).toBe(201);
    expect(res.headers.get("content-type")).toContain("application/json");
    expect(GapItem.parse(await res.json())).toMatchObject({ ...gapInput, status: "open", cardId: null });
  });

  it("POST /gaps/:id/card creates a gap-sourced card with the gap's topic and marks the gap carded", async () => {
    const gap = await createGap();
    const res = await owner.send("POST", `/gaps/${gap.id}/card`, { front: "Find with?", back: "Path compression" });
    expect(res.status).toBe(201);
    const card = Card.parse(await res.json());
    expect(card).toMatchObject({ topic: gapInput.topic, front: "Find with?", back: "Path compression", source: "gap", step: 0, dueOn: "2026-12-01", pool: "active" });
    expect(await listGaps()).toEqual([{ ...gap, status: "carded", cardId: card.id }]);
    expect((await listCards()).map((c) => c.id)).toEqual([card.id]);
  });

  it("GET /gaps lists open gaps first", async () => {
    const carded = await createGap(owner, { topic: "Carded" });
    await createGap(owner, { topic: "Open" });
    await owner.send("POST", `/gaps/${carded.id}/card`, { front: "Q", back: "A" });
    expect((await listGaps()).map((g) => [g.topic, g.status])).toEqual([
      ["Open", "open"],
      ["Carded", "carded"],
    ]);
  });

  it("deleting the card clears the gap's cardId", async () => {
    const gap = await createGap();
    const card = Card.parse(await (await owner.send("POST", `/gaps/${gap.id}/card`, { front: "Q", back: "A" })).json());
    expect((await owner.send("DELETE", `/cards/${card.id}`)).status).toBe(204);
    expect((await listGaps())[0]).toMatchObject({ id: gap.id, cardId: null });
  });

  it("DELETE /gaps/:id returns 204 and the gap is gone", async () => {
    const gap = await createGap();
    const res = await owner.send("DELETE", `/gaps/${gap.id}`);
    expect(res.status).toBe(204);
    expect(await res.text()).toBe("");
    expect(await listGaps()).toEqual([]);
    await expectProblem(await owner.send("DELETE", `/gaps/${gap.id}`), 404);
  });

  it.each([
    ["empty topic", { ...gapInput, topic: "" }],
    ["topic over 80 chars", { ...gapInput, topic: "a".repeat(81) }],
    ["note over 500 chars", { ...gapInput, note: "a".repeat(501) }],
    ["a non-object body", [gapInput]],
    ["malformed JSON", "{not json"],
  ])("POST /gaps with %s returns 400 problem+json and creates nothing", async (_label, body) => {
    await expectProblem(await owner.send("POST", "/gaps", body), 400);
    expect(await listGaps()).toEqual([]);
  });

  it.each([
    ["empty front", { front: "", back: "A" }],
    ["empty back", { front: "Q", back: "" }],
    ["front over 500 chars", { front: "a".repeat(501), back: "A" }],
    ["missing fields", {}],
    ["malformed JSON", "{not json"],
  ])("POST /gaps/:id/card with %s returns 400 problem+json and leaves the gap open", async (_label, body) => {
    const gap = await createGap();
    await expectProblem(await owner.send("POST", `/gaps/${gap.id}/card`, body), 400);
    expect(await listGaps()).toEqual([gap]);
    expect(await listCards()).toEqual([]);
  });
});

describe("revision routes: missing ids", () => {
  it.each([
    ["PATCH", "/cards/:id", { front: "x" }],
    ["DELETE", "/cards/:id", undefined],
    ["POST", "/cards/:id/review", { grade: "pass" }],
    ["POST", "/gaps/:id/card", { front: "Q", back: "A" }],
    ["DELETE", "/gaps/:id", undefined],
  ])("%s %s returns 404 for a missing or malformed id", async (method, path, body) => {
    for (const id of [MISSING_ID, "not-a-uuid"]) {
      await expectProblem(await owner.send(method, path.replace(":id", id), body), 404);
    }
  });
});

type Actor = "anonymous" | "forged" | "other" | "owner";
type Ids = { cardId: string; gapId: string };

const routes = [
  { route: "GET /revision/due", method: "GET", path: () => `/revision/due?date=${DAY}`, body: undefined, other: 200, owner: 200 },
  { route: "GET /cards", method: "GET", path: () => "/cards", body: undefined, other: 200, owner: 200 },
  { route: "POST /cards", method: "POST", path: () => "/cards", body: cardInput, other: 201, owner: 201 },
  { route: "PATCH /cards/:id", method: "PATCH", path: ({ cardId }: Ids) => `/cards/${cardId}`, body: { front: "Hijacked" }, other: 404, owner: 200 },
  { route: "DELETE /cards/:id", method: "DELETE", path: ({ cardId }: Ids) => `/cards/${cardId}`, body: undefined, other: 404, owner: 204 },
  { route: "POST /cards/:id/review", method: "POST", path: ({ cardId }: Ids) => `/cards/${cardId}/review`, body: { grade: "miss" }, other: 404, owner: 200 },
  { route: "GET /gaps", method: "GET", path: () => "/gaps", body: undefined, other: 200, owner: 200 },
  { route: "POST /gaps", method: "POST", path: () => "/gaps", body: gapInput, other: 201, owner: 201 },
  { route: "POST /gaps/:id/card", method: "POST", path: ({ gapId }: Ids) => `/gaps/${gapId}/card`, body: { front: "Q", back: "A" }, other: 404, owner: 201 },
  { route: "DELETE /gaps/:id", method: "DELETE", path: ({ gapId }: Ids) => `/gaps/${gapId}`, body: undefined, other: 404, owner: 204 },
] as const;

const actors: Actor[] = ["anonymous", "forged", "other", "owner"];

describe("revision authz matrix", () => {
  it.each(
    routes.flatMap((row) =>
      actors.map((actor) => ({ ...row, actor, expected: actor === "anonymous" || actor === "forged" ? 401 : row[actor] })),
    ),
  )("$route as $actor returns $expected", async ({ method, path, body, actor, expected }) => {
    const card = await createCard();
    const gap = await createGap();
    const ids = { cardId: card.id, gapId: gap.id };
    const caller = actor === "owner" ? owner : actor === "other" ? other : ctx.client();
    const forged = actor === "forged" ? { cookie: "better-auth.session_token=forged.value" } : {};
    const res = await caller.send(method, path(ids), body, forged);
    if (expected >= 400) await expectProblem(res, expected);
    else expect(res.status).toBe(expected);
    if (actor !== "owner") {
      expect(await listCards()).toEqual([card]);
      expect(await listGaps()).toEqual([gap]);
      expect(await ctx.db.select().from(reviewLogs)).toEqual([]);
    }
  });
});
