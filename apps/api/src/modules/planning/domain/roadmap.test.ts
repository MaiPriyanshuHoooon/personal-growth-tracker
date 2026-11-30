import { describe, expect, it } from "vitest";
import { buildRoadmapPlan } from "./roadmap.js";

const plan = buildRoadmapPlan("2026-11-30");
const dayOf = (date: string) => plan.days.find((d) => d.date === date)!;
const total = (date: string) => dayOf(date).blocks.reduce((sum, b) => sum + b.minutes, 0);
const blocks = (date: string) => dayOf(date).blocks.map((b) => [b.track, b.title, b.minutes]);

const SUNDAY = [
  ["flashcards", 20],
  ["rebuild", 30],
  ["mock", 30],
  ["cheatsheet", 10],
] as const;

describe("buildRoadmapPlan: shape", () => {
  it("spans 34 weeks from Monday 30 Nov 2026 to Sunday 25 Jul 2027", () => {
    expect(plan.weeks).toHaveLength(34);
    expect(plan.weeks[0]).toMatchObject({ weekNo: 1, phaseNumber: 1, startDate: "2026-11-30" });
    expect(plan.weeks[33]).toMatchObject({ weekNo: 34, phaseNumber: 4, startDate: "2027-07-19" });
    expect(plan).toMatchObject({ startDate: "2026-11-30", endDate: "2027-07-25", dailyCapacityMin: 120 });
    expect(plan.days).toHaveLength(238);
    expect(plan.days[0]).toMatchObject({ date: "2026-11-30", weekNo: 1 });
    expect(plan.days.at(-1)).toMatchObject({ date: "2027-07-25", weekNo: 34 });
  });

  it.each([
    [1, "AI engineering", "2026-11-30", "2027-01-03", 1, 5],
    [2, "DSA, backend, design", "2027-01-04", "2027-03-28", 6, 17],
    [3, "Depth and project", "2027-03-29", "2027-05-30", 18, 26],
    [4, "Interview sprint", "2027-05-31", "2027-07-25", 27, 34],
  ])("phase %i %s runs %s to %s (weeks %i-%i)", (number, name, startDate, endDate, firstWeek, lastWeek) => {
    expect(plan.phases[number - 1]).toMatchObject({ number, name, startDate, endDate });
    const weeks = plan.weeks.filter((w) => w.phaseNumber === number).map((w) => w.weekNo);
    expect([weeks[0], weeks.at(-1)]).toEqual([firstWeek, lastWeek]);
  });

  it("keeps every day within 120 minutes", () => {
    expect(plan.days.every((d) => d.blocks.reduce((sum, b) => sum + b.minutes, 0) <= 120)).toBe(true);
  });

  it.each([
    ["2027-01-03", "Capstones and badge lab"],
    ["2027-03-28", "About 100 problems, 8 designs, mini API started"],
    ["2027-05-30", "About 220 problems, 15 designs, deployed service, applications out"],
    ["2027-07-25", "Offers"],
  ])("checkpoint on %s: %s", (date, title) => {
    expect(plan.checkpoints).toContainEqual({ date, title });
  });

  it("has exactly four checkpoints", () => {
    expect(plan.checkpoints).toHaveLength(4);
  });

  it("starts from any given Monday", () => {
    const shifted = buildRoadmapPlan("2026-12-07");
    expect(shifted.days[0]!.date).toBe("2026-12-07");
    expect(shifted.endDate).toBe("2027-08-01");
  });
});

describe("buildRoadmapPlan: daily blocks", () => {
  it.each([
    ["Phase 1 Monday", "2026-11-30", [["ai", "Recall", 10], ["ai", "AI course", 75], ["ai", "Notes", 5], ["ai", "Google Skills", 30]], 120],
    ["Phase 1 Saturday", "2026-12-05", [["ai", "Recall", 10], ["ai", "AI course", 75], ["ai", "Notes", 5], ["ai", "Google Skills", 30]], 120],
    ["Phase 2 Monday", "2027-01-04", [["dsa", "Recall", 10], ["dsa", "DSA", 70], ["backend", "Backend", 35], ["dsa", "Notes", 5]], 120],
    ["Phase 2 Tuesday", "2027-01-05", [["dsa", "Recall", 10], ["dsa", "DSA", 70], ["design", "System design", 35], ["dsa", "Notes", 5]], 120],
    ["Phase 2 Wednesday", "2027-01-06", [["dsa", "Recall", 10], ["dsa", "DSA", 70], ["backend", "Backend", 35], ["dsa", "Notes", 5]], 120],
    ["Phase 2 Thursday", "2027-01-07", [["dsa", "Recall", 10], ["dsa", "DSA", 70], ["design", "System design", 35], ["dsa", "Notes", 5]], 120],
    ["Phase 2 Friday", "2027-01-08", [["dsa", "Recall", 10], ["dsa", "DSA", 70], ["backend", "Backend", 35], ["dsa", "Notes", 5]], 120],
    ["Phase 2 Saturday", "2027-01-09", [["dsa", "Recall", 10], ["dsa", "DSA", 70], ["design", "System design", 35], ["dsa", "Notes", 5]], 120],
    ["Phase 3 Monday", "2027-03-29", [["dsa", "Recall", 10], ["dsa", "DSA", 50], ["design", "System design", 50], ["dsa", "Notes", 10]], 120],
    ["Phase 3 Tuesday", "2027-03-30", [["dsa", "Recall", 10], ["dsa", "DSA", 50], ["backend", "Backend project", 50], ["dsa", "Notes", 10]], 120],
    ["Phase 3 Friday", "2027-04-02", [["dsa", "Recall", 10], ["dsa", "DSA", 50], ["design", "System design", 50], ["dsa", "Notes", 10]], 120],
    ["Phase 3 Saturday", "2027-04-03", [["dsa", "Recall", 10], ["dsa", "DSA", 50], ["backend", "Backend project", 50], ["dsa", "Notes", 10]], 120],
    ["Phase 4 Monday", "2027-05-31", [["dsa", "Mocks and interview prep", 60]], 60],
    ["Phase 4 Saturday", "2027-07-24", [["dsa", "Mocks and interview prep", 60]], 60],
  ] as const)("%s (%s)", (_label, date, expected, minutes) => {
    expect(blocks(date)).toEqual(expected);
    expect(total(date)).toBe(minutes);
  });

  it.each([
    ["Phase 1", "2026-12-06", "ai", true],
    ["Phase 1 last", "2027-01-03", "ai", true],
    ["Phase 2", "2027-01-10", "dsa", false],
    ["Phase 3", "2027-04-04", "dsa", false],
    ["Phase 4", "2027-07-25", "dsa", false],
  ] as const)("%s Sunday %s has the Sunday block", (_label, date, track, withGoogleSkills) => {
    const sunday = dayOf(date).blocks;
    expect(sunday.filter((b) => b.title !== "Google Skills").map((b) => [b.kind, b.minutes])).toEqual(SUNDAY);
    expect(sunday.every((b) => b.track === track)).toBe(true);
    expect(sunday.some((b) => b.title === "Google Skills" && b.minutes === 30)).toBe(withGoogleSkills);
    expect(total(date)).toBe(withGoogleSkills ? 120 : 90);
  });
});

describe("buildRoadmapPlan: week topics", () => {
  it.each([
    [1, /^LLM fundamentals, APIs, streaming/],
    [2, /^RAG foundations, advanced RAG and evaluation \(3\.1–4\.5\)/],
    [5, /^Interview prep and resume \(9\.1–10\.3\)/],
    [6, /^Time complexity, hashmaps, two pointers; REST and FastAPI; estimates$/],
    [12, /^Heap; concurrency and asyncio; API design, rate limiter$/],
    [17, /^Dynamic programming; start a mini REST API/],
    [18, /^Union-Find, tries, mediums; API gateway; project spec$/],
    [26, /^3 timed mocks; mock design interview; behavioural round; month-6 checkpoint$/],
    [27, /^Full-loop mocks, applications, company prep, interviews$/],
    [34, /^Full-loop mocks, applications, company prep, interviews$/],
  ])("week %i topics", (weekNo, topics) => {
    expect(plan.weeks[weekNo - 1]!.topics).toMatch(topics);
  });

  it("gives every week a topic", () => {
    expect(plan.weeks.every((w) => w.topics.length > 0)).toBe(true);
  });
});
