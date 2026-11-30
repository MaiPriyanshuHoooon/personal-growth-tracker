import { addDays, weekdayOf } from "./dates.js";

export type TrackKey = "ai" | "dsa" | "backend" | "design";

export type Block = { kind: string; track: TrackKey; title: string; minutes: number; detail: string | null };

const PHASES = [
  {
    number: 1,
    name: "AI engineering",
    weeks: 5,
    targets: "3 capstones, ADK badge lab",
    checkpoint: "Capstones and badge lab",
  },
  {
    number: 2,
    name: "DSA, backend, design",
    weeks: 12,
    targets: "About 8 problems a week; about 100 by week 17; 8 designs; mini API started",
    checkpoint: "About 100 problems, 8 designs, mini API started",
  },
  {
    number: 3,
    name: "Depth and project",
    weeks: 9,
    targets:
      "12–14 problems a week; about 220 by 30 May; 15 designs; deployed service; applications from week 22 (5–10 a week plus 3 referral requests)",
    checkpoint: "About 220 problems, 15 designs, deployed service, applications out",
  },
  {
    number: 4,
    name: "Interview sprint",
    weeks: 8,
    targets: "2 full-loop mocks a week, 10 applications a week, offers",
    checkpoint: "Offers",
  },
] as const;

const SPRINT_TOPICS = "Full-loop mocks, applications, company prep, interviews";

const WEEK_TOPICS = [
  "LLM fundamentals, APIs, streaming, Pydantic structured output, model cost, prompt engineering (episodes 1.1–2.4); capstones: multi-provider chatbot, extraction pipeline",
  "RAG foundations, advanced RAG and evaluation (3.1–4.5); capstones: Document Q&A v1 and v2",
  "Function calling, ReAct, LangGraph, memory, MCP, multi-agent (5.1–6.4); capstones: research agent, multi-agent MCP workflow",
  "Observability, LLM-as-judge, guardrails, cost, FastAPI, Docker, fine-tuning intro (7.1–8.5)",
  "Interview prep and resume (9.1–10.3); polish one capstone; Phase 1 review",
  "Time complexity, hashmaps, two pointers; REST and FastAPI; estimates",
  "Sliding window, prefix sum; SQL schemas; load balancing, CDN",
  "Fast and slow pointers, list reversal; indexes, transactions; replication, sharding",
  "Kadane, merge intervals; auth (sessions, JWT, OAuth2); caching",
  "Stack; Redis; CAP, consistency",
  "Binary search; queues and workers; event-driven design",
  "Heap; concurrency and asyncio; API design, rate limiter",
  "Backtracking, greedy, bit manipulation; Docker; unique ID, URL shortener",
  "Trees; testing, CI/CD; key-value store",
  "Graphs part 1 (BFS, DFS, cycles, topological sort); NoSQL; news feed",
  "Graphs part 2 (Dijkstra, Bellman-Ford, Prim, Word Ladder); logging, API security; chat system",
  "Dynamic programming; start a mini REST API (Postgres and Redis); a design on paper",
  "Union-Find, tries, mediums; API gateway; project spec",
  "Tree and graph mediums; video streaming; core API",
  "DP mediums; ride matching and geo search; Redis cache, rate limiting",
  "Hard problems; payments and idempotency; async worker; resume polish",
  "Timed contest; autocomplete; Docker, CI, deploy; start applying",
  "Gap-list drills; distributed cache, consistent hashing; tests, metrics, README",
  "Mixed mediums, timed; collaborative editor; load test",
  "Mixed mediums and hards; redo 3 designs; 10-minute project walk-through",
  "3 timed mocks; mock design interview; behavioural round; month-6 checkpoint",
  ...Array<string>(8).fill(SPRINT_TOPICS),
];

const block = (kind: string, track: TrackKey, title: string, minutes: number): Block => ({ kind, track, title, minutes, detail: null });

const splitTopLevel = (text: string, separator: string) => {
  const parts: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < text.length; i++) {
    if (text[i] === "(") depth++;
    else if (text[i] === ")") depth--;
    else if (text[i] === separator && depth === 0) {
      parts.push(text.slice(start, i).trim());
      start = i + 1;
    }
  }
  return [...parts, text.slice(start).trim()];
};

const KIND_GROUPS: Record<number, string[]> = {
  1: ["course"],
  2: ["dsa", "backend", "design"],
  3: ["dsa", "design", "project"],
};

const itemsByKind = (phase: number, topics: string) => {
  const groups = splitTopLevel(topics, ";");
  const kinds = KIND_GROUPS[phase] ?? [];
  return Object.fromEntries(kinds.map((kind, i) => [kind, splitTopLevel(groups[i] ?? "", ",")]));
};

const MAIN_KINDS = new Set(["course", "dsa", "prep"]);
const SATURDAY = 6;

const MON_WED_FRI = new Set([1, 3, 5]);

const weekdayBlocks = (phase: number, weekday: number): Block[] => {
  const monWedFri = MON_WED_FRI.has(weekday);
  if (phase === 1)
    return [
      block("recall", "ai", "Recall", 10),
      block("course", "ai", "AI course", 75),
      block("notes", "ai", "Notes", 5),
      block("google-skills", "ai", "Google Skills", 30),
    ];
  if (phase === 2)
    return [
      block("recall", "dsa", "Recall", 10),
      block("dsa", "dsa", "DSA", 70),
      monWedFri ? block("backend", "backend", "Backend", 35) : block("design", "design", "System design", 35),
      block("notes", "dsa", "Notes", 5),
    ];
  if (phase === 3)
    return [
      block("recall", "dsa", "Recall", 10),
      block("dsa", "dsa", "DSA", 50),
      monWedFri ? block("design", "design", "System design", 50) : block("project", "backend", "Backend project", 50),
      block("notes", "dsa", "Notes", 10),
    ];
  return [block("prep", "dsa", "Mocks and interview prep", 60)];
};

const sundayBlocks = (phase: number): Block[] => {
  const track: TrackKey = phase === 1 ? "ai" : "dsa";
  return [
    block("flashcards", track, "Flashcards", 20),
    block("rebuild", track, "Rebuild one piece from scratch", 30),
    block("mock", track, "Mock interview on this week's topics", 30),
    block("cheatsheet", track, "Cheat-sheet update", 10),
    ...(phase === 1 ? [block("google-skills", track, "Google Skills", 30)] : []),
  ];
};

export const buildRoadmapPlan = (startDate: string) => {
  const mondayOf = (weekNo: number) => addDays(startDate, (weekNo - 1) * 7);
  let lastWeek = 0;
  const phaseWeeks = PHASES.map(({ weeks: count, ...phase }) => {
    const weekNos = Array.from({ length: count }, (_, i) => lastWeek + i + 1);
    lastWeek += count;
    return {
      phase: { ...phase, startDate: mondayOf(weekNos[0]!), endDate: addDays(mondayOf(lastWeek), 6) },
      weeks: weekNos.map((weekNo) => ({ weekNo, phaseNumber: phase.number, startDate: mondayOf(weekNo), topics: WEEK_TOPICS[weekNo - 1]! })),
    };
  });
  const phases = phaseWeeks.map((p) => p.phase);
  const weeks = phaseWeeks.flatMap((p) => p.weeks);

  let previousMain: string | null = null;
  const days = weeks.flatMap((week) => {
    const items = itemsByKind(week.phaseNumber, week.topics);
    const capstones = splitTopLevel(week.topics, ";").find((group) => group.startsWith("capstones:"));
    const used: Record<string, number> = {};
    return Array.from({ length: 7 }, (_, i) => {
      const date = addDays(week.startDate, i);
      const weekday = weekdayOf(date);
      const base = weekday === 0 ? sundayBlocks(week.phaseNumber) : weekdayBlocks(week.phaseNumber, weekday);
      const blocks = base.map((b): Block => {
        if (weekday === 0) return { ...b, detail: week.topics };
        if (b.kind === "recall") return { ...b, detail: previousMain && `Recall: ${previousMain}` };
        if (b.kind === "prep") return { ...b, detail: week.topics };
        const list = items[b.kind];
        if (!list) return b;
        const turn = used[b.kind] ?? 0;
        used[b.kind] = turn + 1;
        const item = list[turn % list.length]!;
        return { ...b, detail: b.kind === "course" && weekday === SATURDAY && capstones ? `${item}; ${capstones}` : item };
      });
      previousMain = weekday === 0 ? week.topics : (blocks.find((b) => MAIN_KINDS.has(b.kind))?.detail ?? previousMain);
      return { date, weekNo: week.weekNo, blocks };
    });
  });

  return {
    name: "Job-switch roadmap",
    startDate,
    endDate: phases.at(-1)!.endDate,
    dailyCapacityMin: 120,
    phases,
    weeks,
    days,
    checkpoints: phases.map((phase) => ({ date: phase.endDate, title: phase.checkpoint })),
  };
};

export type RoadmapPlan = ReturnType<typeof buildRoadmapPlan>;
