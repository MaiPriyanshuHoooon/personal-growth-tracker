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

const detailOf = (date: string, kind: string) => dayOf(date).blocks.find((b) => b.kind === kind)!.detail;
const WEEK_1 = plan.weeks[0]!.topics;
const WEEK_6 = plan.weeks[5]!.topics;

describe("buildRoadmapPlan: block detail", () => {
  it.each([
    ["Phase 1 Monday course", "2026-11-30", "course", "LLM fundamentals"],
    ["Phase 1 Tuesday course", "2026-12-01", "course", "APIs"],
    ["Phase 1 Wednesday course", "2026-12-02", "course", "streaming"],
    ["Phase 1 Thursday course", "2026-12-03", "course", "Pydantic structured output"],
    ["Phase 1 Friday course", "2026-12-04", "course", "model cost"],
    ["Phase 1 week 2 Monday course", "2026-12-07", "course", "RAG foundations"],
    ["Phase 1 week 2 Tuesday course", "2026-12-08", "course", "advanced RAG and evaluation (3.1–4.5)"],
    ["Phase 1 week 2 Wednesday course cycles", "2026-12-09", "course", "RAG foundations"],
    ["Phase 1 week 2 Friday course cycles", "2026-12-11", "course", "RAG foundations"],
    ["Phase 1 week 4 Saturday course without capstones", "2026-12-26", "course", "Docker"],
    ["Phase 1 Tuesday recall", "2026-12-01", "recall", "Recall: LLM fundamentals"],
    ["Phase 1 Saturday recall", "2026-12-05", "recall", "Recall: model cost"],
    ["Phase 1 week 2 Monday recall is Sunday's topics", "2026-12-07", "recall", `Recall: ${WEEK_1}`],
    ["Phase 2 Monday DSA", "2027-01-04", "dsa", "Time complexity"],
    ["Phase 2 Tuesday DSA", "2027-01-05", "dsa", "hashmaps"],
    ["Phase 2 Wednesday DSA", "2027-01-06", "dsa", "two pointers"],
    ["Phase 2 Thursday DSA cycles", "2027-01-07", "dsa", "Time complexity"],
    ["Phase 2 Saturday DSA", "2027-01-09", "dsa", "two pointers"],
    ["Phase 2 Monday backend", "2027-01-04", "backend", "REST and FastAPI"],
    ["Phase 2 Friday backend cycles", "2027-01-08", "backend", "REST and FastAPI"],
    ["Phase 2 Tuesday design", "2027-01-05", "design", "estimates"],
    ["Phase 2 week 7 Tuesday design", "2027-01-12", "design", "load balancing"],
    ["Phase 2 week 7 Thursday design", "2027-01-14", "design", "CDN"],
    ["Phase 2 week 7 Saturday design cycles", "2027-01-16", "design", "load balancing"],
    ["Phase 2 week 9 Wednesday backend keeps commas inside brackets", "2027-01-27", "backend", "auth (sessions, JWT, OAuth2)"],
    ["Phase 2 week 16 Tuesday DSA keeps commas inside brackets", "2027-03-16", "dsa", "Graphs part 2 (Dijkstra, Bellman-Ford, Prim, Word Ladder)"],
    ["Phase 2 week 6 Monday recall is Sunday's topics", "2027-01-04", "recall", `Recall: ${plan.weeks[4]!.topics}`],
    ["Phase 3 week 18 Monday DSA", "2027-03-29", "dsa", "Union-Find"],
    ["Phase 3 week 18 Tuesday DSA", "2027-03-30", "dsa", "tries"],
    ["Phase 3 week 18 Monday design", "2027-03-29", "design", "API gateway"],
    ["Phase 3 week 18 Tuesday backend project", "2027-03-30", "project", "project spec"],
    ["Phase 3 week 20 Tuesday backend project", "2027-04-13", "project", "Redis cache"],
    ["Phase 3 week 20 Thursday backend project", "2027-04-15", "project", "rate limiting"],
    ["Phase 3 week 20 Saturday backend project cycles", "2027-04-17", "project", "Redis cache"],
  ] as const)("%s (%s %s) -> %s", (_label, date, kind, detail) => {
    expect(detailOf(date, kind)).toBe(detail);
  });

  it("Phase 1 Saturday course gets its item plus the capstone text", () => {
    const detail = detailOf("2026-12-05", "course")!;
    expect(detail).toContain("prompt engineering (episodes 1.1–2.4)");
    expect(detail).toContain("multi-provider chatbot, extraction pipeline");
  });

  it("Phase 1 week 2 Saturday course gets the cycled item plus the capstone text", () => {
    const detail = detailOf("2026-12-12", "course")!;
    expect(detail).toContain("advanced RAG and evaluation (3.1–4.5)");
    expect(detail).toContain("Document Q&A v1 and v2");
  });

  it("Phase 1 weekday courses before Saturday carry no capstone text", () => {
    for (const date of ["2026-11-30", "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04"]) {
      expect(detailOf(date, "course")).not.toContain("capstone");
    }
  });

  it("Phase 2 recall repeats the previous day's DSA item", () => {
    expect(detailOf("2027-01-05", "recall")).toMatch(/^Recall: /);
    expect(detailOf("2027-01-05", "recall")).toContain("Time complexity");
  });

  it.each([
    ["Phase 1", "2026-12-06", WEEK_1],
    ["Phase 2", "2027-01-10", WEEK_6],
    ["Phase 3", "2027-04-04", plan.weeks[17]!.topics],
  ])("%s Sunday (%s) blocks all carry the week's topics", (_label, date, topics) => {
    expect(dayOf(date).blocks.map((b) => b.detail)).toEqual(dayOf(date).blocks.map(() => topics));
  });

  it("every Phase 1–3 main block has a detail", () => {
    const main = new Set(["course", "dsa", "backend", "design", "project", "recall"]);
    const early = plan.days.filter((d) => d.date < "2027-05-31" && d.date > "2026-11-30");
    expect(early.flatMap((d) => d.blocks.filter((b) => main.has(b.kind))).every((b) => typeof b.detail === "string" && b.detail.length > 0)).toBe(true);
  });
});
