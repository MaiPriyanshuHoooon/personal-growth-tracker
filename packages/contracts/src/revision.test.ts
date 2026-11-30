import { describe, expect, it } from "vitest";
import { Card, CardCreate, CardReview, CardUpdate, DueResponse, GapCreate, GapItem, GapToCard } from "./index";

type Row = [label: string, input: unknown, ok: boolean];

const CARD_ID = "22222222-2222-4222-8222-222222222222";
const valid = { topic: "Graphs", front: "When is BFS optimal?", back: "Unweighted shortest paths" };

const cardJson = {
  id: CARD_ID,
  topic: "Graphs",
  front: "When is BFS optimal?",
  back: "Unweighted shortest paths",
  step: 0,
  dueOn: "2026-12-01",
  pool: "active",
  source: "manual",
  resolveFromBlank: false,
  createdAt: "2026-11-30T04:00:00.000Z",
};

const gapJson = {
  id: "33333333-3333-4333-8333-333333333333",
  topic: "Union find",
  note: "Forgot path compression",
  status: "open",
  cardId: null,
  createdAt: "2026-11-30T04:00:00.000Z",
};

describe("CardCreate", () => {
  it.each<Row>([
    ["minimal valid input", valid, true],
    ["source gap", { ...valid, source: "gap" }, true],
    ["source mock", { ...valid, source: "mock" }, true],
    ["topic at 80 chars", { ...valid, topic: "a".repeat(80) }, true],
    ["front at 500 chars", { ...valid, front: "a".repeat(500) }, true],
    ["back at 2000 chars", { ...valid, back: "a".repeat(2000) }, true],
    ["empty topic", { ...valid, topic: "" }, false],
    ["whitespace-only topic", { ...valid, topic: "   " }, false],
    ["topic over 80 chars", { ...valid, topic: "a".repeat(81) }, false],
    ["empty front", { ...valid, front: "" }, false],
    ["front over 500 chars", { ...valid, front: "a".repeat(501) }, false],
    ["empty back", { ...valid, back: "" }, false],
    ["back over 2000 chars", { ...valid, back: "a".repeat(2001) }, false],
    ["unknown source", { ...valid, source: "ai" }, false],
    ["missing back", { topic: "Graphs", front: "Q" }, false],
    ["missing front", { topic: "Graphs", back: "A" }, false],
    ["missing topic", { front: "Q", back: "A" }, false],
    ["front as a number", { ...valid, front: 42 }, false],
    ["an array", [valid], false],
  ])("%s -> valid %s", (_label, input, ok) => {
    expect(CardCreate.safeParse(input).success).toBe(ok);
  });

  it("defaults source to manual", () => {
    expect(CardCreate.parse(valid).source).toBe("manual");
  });

  it("keeps an explicit source", () => {
    expect(CardCreate.parse({ ...valid, source: "gap" }).source).toBe("gap");
  });
});

describe("CardUpdate", () => {
  it.each<Row>([
    ["front only", { front: "New front" }, true],
    ["back only", { back: "New back" }, true],
    ["topic only", { topic: "Trees" }, true],
    ["all three", valid, true],
    ["empty topic", { topic: "" }, false],
    ["front over 500 chars", { front: "a".repeat(501) }, false],
    ["back over 2000 chars", { back: "a".repeat(2001) }, false],
    ["empty back", { back: "" }, false],
  ])("%s -> valid %s", (_label, input, ok) => {
    expect(CardUpdate.safeParse(input).success).toBe(ok);
  });
});

describe("CardReview", () => {
  it.each<Row>([
    ["pass", { grade: "pass" }, true],
    ["miss", { grade: "miss" }, true],
    ["hard", { grade: "hard" }, false],
    ["uppercase", { grade: "PASS" }, false],
    ["missing grade", {}, false],
    ["a bare string", "pass", false],
  ])("%s -> valid %s", (_label, input, ok) => {
    expect(CardReview.safeParse(input).success).toBe(ok);
  });
});

describe("Card", () => {
  it.each<Row>([
    ["new card", cardJson, true],
    ["re-solve from blank", { ...cardJson, step: 3, resolveFromBlank: true }, true],
    ["monthly card", { ...cardJson, step: 4, pool: "monthly" }, true],
    ["gap card", { ...cardJson, source: "gap" }, true],
    ["agent card", { ...cardJson, source: "agent" }, true],
    ["step 5", { ...cardJson, step: 5 }, false],
    ["negative step", { ...cardJson, step: -1 }, false],
    ["unknown pool", { ...cardJson, pool: "archived" }, false],
    ["unknown source", { ...cardJson, source: "ai" }, false],
    ["bad dueOn", { ...cardJson, dueOn: "2026-02-30" }, false],
    ["bad id", { ...cardJson, id: "nope" }, false],
    ["missing resolveFromBlank", { ...cardJson, resolveFromBlank: undefined }, false],
  ])("%s -> valid %s", (_label, input, ok) => {
    expect(Card.safeParse(input).success).toBe(ok);
  });

  it("coerces createdAt to a Date", () => {
    expect(Card.parse(cardJson).createdAt).toBeInstanceOf(Date);
  });
});

describe("GapCreate", () => {
  it.each<Row>([
    ["topic and note", { topic: "Union find", note: "Forgot path compression" }, true],
    ["empty note", { topic: "Union find", note: "" }, true],
    ["note at 500 chars", { topic: "Union find", note: "a".repeat(500) }, true],
    ["topic at 80 chars", { topic: "a".repeat(80), note: "" }, true],
    ["empty topic", { topic: "", note: "x" }, false],
    ["whitespace-only topic", { topic: "  ", note: "x" }, false],
    ["topic over 80 chars", { topic: "a".repeat(81), note: "" }, false],
    ["note over 500 chars", { topic: "Union find", note: "a".repeat(501) }, false],
    ["missing topic", { note: "x" }, false],
  ])("%s -> valid %s", (_label, input, ok) => {
    expect(GapCreate.safeParse(input).success).toBe(ok);
  });
});

describe("GapToCard", () => {
  it.each<Row>([
    ["front and back", { front: "Q", back: "A" }, true],
    ["empty front", { front: "", back: "A" }, false],
    ["empty back", { front: "Q", back: "" }, false],
    ["front over 500 chars", { front: "a".repeat(501), back: "A" }, false],
    ["back over 2000 chars", { front: "Q", back: "a".repeat(2001) }, false],
    ["missing back", { front: "Q" }, false],
  ])("%s -> valid %s", (_label, input, ok) => {
    expect(GapToCard.safeParse(input).success).toBe(ok);
  });
});

describe("GapItem", () => {
  it.each<Row>([
    ["open gap", gapJson, true],
    ["carded gap", { ...gapJson, status: "carded", cardId: CARD_ID }, true],
    ["unknown status", { ...gapJson, status: "closed" }, false],
    ["bad cardId", { ...gapJson, cardId: "nope" }, false],
    ["missing cardId", { ...gapJson, cardId: undefined }, false],
  ])("%s -> valid %s", (_label, input, ok) => {
    expect(GapItem.safeParse(input).success).toBe(ok);
  });
});

describe("DueResponse", () => {
  const upcoming = [{ date: "2026-12-01", count: 2 }];

  it.each<Row>([
    ["due, cumulative and upcoming", { date: "2026-12-01", due: [cardJson], cumulative: [{ ...cardJson, step: 4, pool: "monthly" }], upcoming }, true],
    ["all empty", { date: "2026-12-01", due: [], cumulative: [], upcoming: [] }, true],
    ["zero count", { date: "2026-12-01", due: [], cumulative: [], upcoming: [{ date: "2026-12-02", count: 0 }] }, true],
    ["bad date", { date: "tomorrow", due: [], cumulative: [], upcoming }, false],
    ["missing cumulative", { date: "2026-12-01", due: [], upcoming }, false],
    ["missing upcoming", { date: "2026-12-01", due: [], cumulative: [] }, false],
    ["negative count", { date: "2026-12-01", due: [], cumulative: [], upcoming: [{ date: "2026-12-02", count: -1 }] }, false],
    ["fractional count", { date: "2026-12-01", due: [], cumulative: [], upcoming: [{ date: "2026-12-02", count: 1.5 }] }, false],
    ["bad upcoming date", { date: "2026-12-01", due: [], cumulative: [], upcoming: [{ date: "12/02", count: 1 }] }, false],
    ["bad card", { date: "2026-12-01", due: [{ id: "x" }], cumulative: [], upcoming }, false],
  ])("%s -> valid %s", (_label, input, ok) => {
    expect(DueResponse.safeParse(input).success).toBe(ok);
  });
});
