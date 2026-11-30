import { describe, expect, it } from "vitest";
import {
  STEPS,
  firstSundayOfNextMonth,
  fixedIntervalScheduler,
  pickCumulative,
  resolveFromBlank,
  scheduleNew,
  sundayOnOrAfter,
} from "./scheduler.js";

type Pool = "active" | "monthly";
const card = (step: number, pool: Pool = "active", dueOn = "2026-12-01") => ({ step, pool, dueOn });

describe("STEPS", () => {
  it("is the 1/3/7/21/45 ladder", () => {
    expect(STEPS).toEqual([1, 3, 7, 21, 45]);
  });
});

describe("scheduleNew", () => {
  it.each([
    ["a Monday", "2026-11-30", "2026-12-01"],
    ["a Saturday, no Sunday snap for the first day", "2026-12-05", "2026-12-06"],
    ["a Sunday", "2026-12-06", "2026-12-07"],
    ["month end", "2027-02-28", "2027-03-01"],
    ["year end", "2026-12-31", "2027-01-01"],
    ["leap day eve", "2028-02-28", "2028-02-29"],
  ])("created on %s (%s) is due the next day %s at step 0 in the active pool", (_label, createdOn, dueOn) => {
    expect(scheduleNew(createdOn)).toEqual({ step: 0, dueOn, pool: "active" });
  });
});

describe("fixedIntervalScheduler.next: pass", () => {
  it.each([
    ["step 0 on Tue, +3 = Fri snaps to Sunday", card(0), "2026-12-01", { step: 1, dueOn: "2026-12-06", pool: "active" }],
    ["step 0 on Thu, +3 lands on Sunday", card(0), "2026-12-03", { step: 1, dueOn: "2026-12-06", pool: "active" }],
    ["step 0 on Sat, +3 = Tue snaps to next Sunday", card(0), "2026-12-05", { step: 1, dueOn: "2026-12-13", pool: "active" }],
    ["step 0 on Sun, +3 = Wed snaps to Sunday", card(0), "2026-12-06", { step: 1, dueOn: "2026-12-13", pool: "active" }],
    ["step 1 on Sun, +7 stays Sunday", card(1), "2026-12-06", { step: 2, dueOn: "2026-12-13", pool: "active" }],
    ["step 1 on Tue, +7 = Tue snaps to Sunday", card(1), "2026-12-08", { step: 2, dueOn: "2026-12-20", pool: "active" }],
    ["step 1 on Wed, +7 crosses the year and snaps", card(1), "2026-12-30", { step: 2, dueOn: "2027-01-10", pool: "active" }],
    ["step 2 on Sun, +21 no snap", card(2), "2026-12-13", { step: 3, dueOn: "2027-01-03", pool: "active" }],
    ["step 2 on Tue, +21 does not snap", card(2), "2026-12-08", { step: 3, dueOn: "2026-12-29", pool: "active" }],
    ["step 3 on Sun, +45 does not snap", card(3), "2027-01-03", { step: 4, dueOn: "2027-02-17", pool: "active" }],
    ["step 3 across a leap February", card(3), "2028-01-20", { step: 4, dueOn: "2028-03-05", pool: "active" }],
    ["step 4 graduates to the monthly pool", card(4), "2027-02-17", { step: 4, dueOn: "2027-03-07", pool: "monthly" }],
    ["step 4 in December graduates into January", card(4), "2026-12-20", { step: 4, dueOn: "2027-01-03", pool: "monthly" }],
    ["monthly stays monthly", card(4, "monthly"), "2027-03-07", { step: 4, dueOn: "2027-04-04", pool: "monthly" }],
    ["monthly reviewed late in the month", card(4, "monthly"), "2027-07-31", { step: 4, dueOn: "2027-08-01", pool: "monthly" }],
  ])("%s", (_label, current, reviewedOn, expected) => {
    expect(fixedIntervalScheduler.next(current, "pass", reviewedOn)).toEqual(expected);
  });

  it("walks the whole chain 1, 3, 7, 21, 45 then monthly from a Monday", () => {
    let state: { step: number; dueOn: string; pool: Pool } = scheduleNew("2026-11-30");
    const seen = [state];
    for (let i = 0; i < 6; i += 1) {
      state = fixedIntervalScheduler.next(state, "pass", state.dueOn);
      seen.push(state);
    }
    expect(seen).toEqual([
      { step: 0, dueOn: "2026-12-01", pool: "active" },
      { step: 1, dueOn: "2026-12-06", pool: "active" },
      { step: 2, dueOn: "2026-12-13", pool: "active" },
      { step: 3, dueOn: "2027-01-03", pool: "active" },
      { step: 4, dueOn: "2027-02-17", pool: "active" },
      { step: 4, dueOn: "2027-03-07", pool: "monthly" },
      { step: 4, dueOn: "2027-04-04", pool: "monthly" },
    ]);
  });
});

describe("fixedIntervalScheduler.next: miss", () => {
  it.each([
    ["step 0", card(0), "2026-12-01", "2026-12-02"],
    ["step 1", card(1), "2026-12-06", "2026-12-07"],
    ["step 2", card(2), "2026-12-13", "2026-12-14"],
    ["step 3", card(3), "2027-01-03", "2027-01-04"],
    ["step 4", card(4), "2027-02-17", "2027-02-18"],
    ["the monthly pool", card(4, "monthly"), "2027-03-07", "2027-03-08"],
    ["a year end review", card(3), "2026-12-31", "2027-01-01"],
    ["a review long after the due date", card(2, "active", "2026-12-13"), "2027-01-20", "2027-01-21"],
  ])("from %s resets to step 0 in the active pool due the next day", (_label, current, reviewedOn, dueOn) => {
    expect(fixedIntervalScheduler.next(current, "miss", reviewedOn)).toEqual({ step: 0, dueOn, pool: "active" });
  });
});

describe("resolveFromBlank", () => {
  it.each([
    [0, "active", false],
    [1, "active", false],
    [2, "active", false],
    [3, "active", true],
    [4, "active", true],
    [3, "monthly", false],
    [4, "monthly", false],
  ] as [number, Pool, boolean][])("step %i in the %s pool -> %s", (step, pool, expected) => {
    expect(resolveFromBlank(step, pool)).toBe(expected);
  });
});

describe("sundayOnOrAfter", () => {
  it.each([
    ["Monday", "2026-11-30", "2026-12-06"],
    ["Tuesday", "2026-12-01", "2026-12-06"],
    ["Saturday", "2026-12-05", "2026-12-06"],
    ["Sunday stays", "2026-12-06", "2026-12-06"],
    ["across a month", "2027-02-26", "2027-02-28"],
    ["across the year", "2026-12-28", "2027-01-03"],
    ["across a leap day", "2028-02-28", "2028-03-05"],
  ])("%s %s -> %s", (_label, date, expected) => {
    expect(sundayOnOrAfter(date)).toBe(expected);
  });
});

describe("firstSundayOfNextMonth", () => {
  it.each([
    ["late November", "2026-11-30", "2026-12-06"],
    ["a Sunday input", "2026-12-06", "2027-01-03"],
    ["December rolls into January", "2026-12-15", "2027-01-03"],
    ["December 31st", "2026-12-31", "2027-01-03"],
    ["February in a common year", "2027-02-17", "2027-03-07"],
    ["the 1st is itself a Sunday", "2027-07-31", "2027-08-01"],
    ["the 1st of a month", "2027-03-01", "2027-04-04"],
    ["leap February", "2028-02-29", "2028-03-05"],
  ])("%s %s -> %s", (_label, date, expected) => {
    expect(firstSundayOfNextMonth(date)).toBe(expected);
  });
});

const monthly = (id: string, topic: string) => ({ id, topic, step: 4, pool: "monthly" as const, dueOn: "2026-12-06" });
const pool = Array.from({ length: 12 }, (_, i) => monthly(`card-${i}`, `topic-${i % 8}`));
const ids = (cards: { id: string }[]) => cards.map((c) => c.id);

describe("pickCumulative", () => {
  it.each([
    ["seed-a", 5],
    ["seed-b", 5],
    ["user-1|2026-12-06", 5],
    ["user-2|2026-12-06", 3],
    ["", 1],
  ])("seed %j picks at most %i cards with distinct topics from the input", (seed, limit) => {
    const picked = pickCumulative(pool, seed, limit);
    expect(picked).toHaveLength(limit);
    expect(new Set(picked.map((c) => c.topic)).size).toBe(picked.length);
    picked.forEach((c) => expect(pool).toContainEqual(c));
  });

  it("defaults the limit to 5", () => {
    expect(pickCumulative(pool, "seed-a")).toHaveLength(5);
  });

  it("is deterministic for a seed", () => {
    expect(ids(pickCumulative(pool, "user-1|2026-12-06"))).toEqual(ids(pickCumulative(pool, "user-1|2026-12-06")));
  });

  it("varies across seeds", () => {
    const picks = new Set(Array.from({ length: 20 }, (_, i) => ids(pickCumulative(pool, `seed-${i}`)).sort().join(",")));
    expect(picks.size).toBeGreaterThan(1);
  });

  it.each([
    ["no cards", [], []],
    ["one card", [monthly("a", "Graphs")], ["a"]],
    ["three distinct topics", [monthly("a", "Graphs"), monthly("b", "DP"), monthly("c", "Heaps")], ["a", "b", "c"]],
  ])("returns all of %s when fewer than the limit", (_label, cards, expected) => {
    expect(ids(pickCumulative(cards, "seed")).sort()).toEqual(expected);
  });

  it("keeps one card per topic when only duplicates remain", () => {
    const cards = [monthly("a", "Graphs"), monthly("b", "Graphs"), monthly("c", "DP")];
    const picked = pickCumulative(cards, "seed");
    expect(picked.map((c) => c.topic).sort()).toEqual(["DP", "Graphs"]);
  });

  it("does not mutate the input", () => {
    const copy = pool.map((c) => ({ ...c }));
    pickCumulative(pool, "seed-a");
    expect(pool).toEqual(copy);
  });
});
