import { describe, expect, it } from "vitest";
import {
  ApiEnv,
  InterviewCreate,
  InterviewDetail,
  MockMessage,
  MockSession,
  Proposal,
  ROUND_TYPES,
  RoadmapProposalPayload,
  RoundType,
  Scorecard,
  TurnRequest,
  TurnResponse,
} from "./index";

type Row = [label: string, input: unknown, ok: boolean];

const SESSION_ID = "44444444-4444-4444-8444-444444444444";
const MESSAGE_ID = "55555555-5555-4555-8555-555555555555";
const PROPOSAL_ID = "66666666-6666-4666-8666-666666666666";
const CREATED_AT = "2026-11-30T04:00:00.000Z";

const criterion = { score: 3, evidence: "Explained BFS layering" };
const criteria = { correctness: criterion, problem_solving: criterion, communication: criterion, depth: criterion, hint_handling: criterion };
const gap = { topic: "Union find", relearn: "Week 4 notes" };
const flashcard = { front: "When is BFS optimal?", back: "Unweighted shortest paths" };

const scorecardJson = {
  criteria,
  signal: "borderline",
  gaps: [gap, gap, gap],
  model_answers: [{ question: "Shortest path?", outline: "BFS from source" }],
  flashcards: [flashcard, flashcard, flashcard],
};

const sessionJson = {
  id: SESSION_ID,
  roundType: "dsa",
  week: 3,
  status: "active",
  scorecard: null,
  createdAt: CREATED_AT,
  completedAt: null,
};

const messageJson = { id: MESSAGE_ID, sessionId: SESSION_ID, role: "model", text: "Explain BFS.", createdAt: CREATED_AT };

const cardsProposalJson = {
  id: PROPOSAL_ID,
  sourceSessionId: SESSION_ID,
  kind: "cards",
  payload: { cards: [flashcard] },
  status: "pending",
  createdAt: CREATED_AT,
  decidedAt: null,
};

const scorecardProposalJson = { ...cardsProposalJson, kind: "scorecard", payload: { scorecard: scorecardJson } };

describe("RoundType", () => {
  it("lists the six round types", () => {
    expect(ROUND_TYPES).toEqual(["concept", "dsa", "system_design", "ai", "behavioural", "full_loop"]);
  });

  it.each<Row>([
    ...ROUND_TYPES.map((r): Row => [r, r, true]),
    ["uppercase", "DSA", false],
    ["american spelling", "behavioral", false],
    ["empty", "", false],
    ["a number", 1, false],
  ])("%s -> valid %s", (_label, input, ok) => {
    expect(RoundType.safeParse(input).success).toBe(ok);
  });
});

describe("InterviewCreate", () => {
  const valid = { roundType: "dsa", week: 3 };

  it.each<Row>([
    ["dsa week 3", valid, true],
    ["week 1", { ...valid, week: 1 }, true],
    ["week 34", { ...valid, week: 34 }, true],
    ["full loop", { roundType: "full_loop", week: 20 }, true],
    ["week 0", { ...valid, week: 0 }, false],
    ["week 35", { ...valid, week: 35 }, false],
    ["fractional week", { ...valid, week: 1.5 }, false],
    ["week as a string", { ...valid, week: "3" }, false],
    ["unknown round", { ...valid, roundType: "trivia" }, false],
    ["missing week", { roundType: "dsa" }, false],
    ["missing roundType", { week: 3 }, false],
    ["an array", [valid], false],
  ])("%s -> valid %s", (_label, input, ok) => {
    expect(InterviewCreate.safeParse(input).success).toBe(ok);
  });
});

describe("TurnRequest", () => {
  it.each<Row>([
    ["a message", { message: "Use BFS" }, true],
    ["one char", { message: "a" }, true],
    ["4000 chars", { message: "a".repeat(4000) }, true],
    ["empty", { message: "" }, false],
    ["whitespace only", { message: "   " }, false],
    ["4001 chars", { message: "a".repeat(4001) }, false],
    ["a number", { message: 42 }, false],
    ["missing message", {}, false],
  ])("%s -> valid %s", (_label, input, ok) => {
    expect(TurnRequest.safeParse(input).success).toBe(ok);
  });

  it("trims the message", () => {
    expect(TurnRequest.parse({ message: "  Use BFS \n" }).message).toBe("Use BFS");
  });
});

describe("Scorecard", () => {
  it.each<Row>([
    ["full scorecard", scorecardJson, true],
    ["no model answers", { ...scorecardJson, model_answers: [] }, true],
    ["model answers omitted", { ...scorecardJson, model_answers: undefined }, true],
    ["20 model answers", { ...scorecardJson, model_answers: Array(20).fill(scorecardJson.model_answers[0]) }, true],
    ["5 flashcards", { ...scorecardJson, flashcards: Array(5).fill(flashcard) }, true],
    ["pass", { ...scorecardJson, signal: "pass" }, true],
    ["fail", { ...scorecardJson, signal: "fail" }, true],
    ["scores 1 and 5", { ...scorecardJson, criteria: { ...criteria, correctness: { ...criterion, score: 1 }, depth: { ...criterion, score: 5 } } }, true],
    ["evidence at 500 chars", { ...scorecardJson, criteria: { ...criteria, depth: { score: 2, evidence: "a".repeat(500) } } }, true],
    ["21 model answers", { ...scorecardJson, model_answers: Array(21).fill(scorecardJson.model_answers[0]) }, false],
    ["2 gaps", { ...scorecardJson, gaps: [gap, gap] }, false],
    ["4 gaps", { ...scorecardJson, gaps: [gap, gap, gap, gap] }, false],
    ["2 flashcards", { ...scorecardJson, flashcards: [flashcard, flashcard] }, false],
    ["6 flashcards", { ...scorecardJson, flashcards: Array(6).fill(flashcard) }, false],
    ["score 0", { ...scorecardJson, criteria: { ...criteria, depth: { ...criterion, score: 0 } } }, false],
    ["score 6", { ...scorecardJson, criteria: { ...criteria, depth: { ...criterion, score: 6 } } }, false],
    ["fractional score", { ...scorecardJson, criteria: { ...criteria, depth: { ...criterion, score: 2.5 } } }, false],
    ["empty evidence", { ...scorecardJson, criteria: { ...criteria, depth: { score: 2, evidence: "" } } }, false],
    ["evidence over 500 chars", { ...scorecardJson, criteria: { ...criteria, depth: { score: 2, evidence: "a".repeat(501) } } }, false],
    ["missing criterion", { ...scorecardJson, criteria: { ...criteria, hint_handling: undefined } }, false],
    ["extra criterion", { ...scorecardJson, criteria: { ...criteria, style: criterion } }, false],
    ["extra top-level key", { ...scorecardJson, notes: "x" }, false],
    ["unknown signal", { ...scorecardJson, signal: "strong" }, false],
    ["empty gap topic", { ...scorecardJson, gaps: [{ ...gap, topic: "" }, gap, gap] }, false],
    ["gap relearn over 200 chars", { ...scorecardJson, gaps: [{ ...gap, relearn: "a".repeat(201) }, gap, gap] }, false],
    ["flashcard back over 1000 chars", { ...scorecardJson, flashcards: [{ ...flashcard, back: "a".repeat(1001) }, flashcard, flashcard] }, false],
    ["empty flashcard front", { ...scorecardJson, flashcards: [{ ...flashcard, front: "" }, flashcard, flashcard] }, false],
    ["model answer outline over 2000 chars", { ...scorecardJson, model_answers: [{ question: "Q", outline: "a".repeat(2001) }] }, false],
  ])("%s -> valid %s", (_label, input, ok) => {
    expect(Scorecard.safeParse(input).success).toBe(ok);
  });
});

describe("MockSession", () => {
  it.each<Row>([
    ["active session", sessionJson, true],
    ["completed with scorecard", { ...sessionJson, status: "completed", scorecard: scorecardJson, completedAt: CREATED_AT }, true],
    ["unknown status", { ...sessionJson, status: "paused" }, false],
    ["unknown round", { ...sessionJson, roundType: "trivia" }, false],
    ["week 35", { ...sessionJson, week: 35 }, false],
    ["invalid scorecard", { ...sessionJson, scorecard: { signal: "pass" } }, false],
    ["bad id", { ...sessionJson, id: "nope" }, false],
    ["missing completedAt", { ...sessionJson, completedAt: undefined }, false],
  ])("%s -> valid %s", (_label, input, ok) => {
    expect(MockSession.safeParse(input).success).toBe(ok);
  });

  it("coerces timestamps to Dates", () => {
    const parsed = MockSession.parse({ ...sessionJson, completedAt: CREATED_AT });
    expect(parsed.createdAt).toBeInstanceOf(Date);
    expect(parsed.completedAt).toBeInstanceOf(Date);
  });
});

describe("MockMessage", () => {
  it.each<Row>([
    ["model message", messageJson, true],
    ["user message", { ...messageJson, role: "user" }, true],
    ["system role", { ...messageJson, role: "system" }, false],
    ["tool role", { ...messageJson, role: "tool" }, false],
    ["bad sessionId", { ...messageJson, sessionId: "nope" }, false],
    ["missing text", { ...messageJson, text: undefined }, false],
  ])("%s -> valid %s", (_label, input, ok) => {
    expect(MockMessage.safeParse(input).success).toBe(ok);
  });
});

describe("Proposal", () => {
  it.each<Row>([
    ["pending cards", cardsProposalJson, true],
    ["five cards", { ...cardsProposalJson, payload: { cards: Array(5).fill(flashcard) } }, true],
    ["approved cards", { ...cardsProposalJson, status: "approved", decidedAt: CREATED_AT }, true],
    ["rejected cards", { ...cardsProposalJson, status: "rejected", decidedAt: CREATED_AT }, true],
    ["no source session", { ...cardsProposalJson, sourceSessionId: null }, true],
    ["pending scorecard", scorecardProposalJson, true],
    ["plan", { ...cardsProposalJson, kind: "plan", payload: { weeks: [{ week: 1, days: [{ offset: 0, title: "Chords", minutes: 20 }] }] } }, true],
    ["plan with no weeks", { ...cardsProposalJson, kind: "plan", payload: { weeks: [] } }, false],
    ["no cards", { ...cardsProposalJson, payload: { cards: [] } }, false],
    ["six cards", { ...cardsProposalJson, payload: { cards: Array(6).fill(flashcard) } }, false],
    ["card missing back", { ...cardsProposalJson, payload: { cards: [{ front: "Q" }] } }, false],
    ["card with empty front", { ...cardsProposalJson, payload: { cards: [{ front: "", back: "A" }] } }, false],
    ["cards not an array", { ...cardsProposalJson, payload: { cards: "Q/A" } }, false],
    ["scorecard with two gaps", { ...scorecardProposalJson, payload: { scorecard: { ...scorecardJson, gaps: [gap, gap] } } }, false],
    ["scorecard kind with cards payload", { ...scorecardProposalJson, payload: { cards: [flashcard] } }, false],
    ["roadmap from chat", { ...cardsProposalJson, agent: "chat", sourceSessionId: null, kind: "roadmap", payload: { summary: "Rename phase 1", ops: [{ op: "update_phase", phase: 1, name: "Basics" }] } }, true],
    ["roadmap with no ops", { ...cardsProposalJson, kind: "roadmap", payload: { summary: "Nothing", ops: [] } }, false],
    ["unknown kind", { ...cardsProposalJson, kind: "email" }, false],
    ["unknown status", { ...cardsProposalJson, status: "expired" }, false],
    ["bad id", { ...cardsProposalJson, id: "nope" }, false],
  ])("%s -> valid %s", (_label, input, ok) => {
    expect(Proposal.safeParse(input).success).toBe(ok);
  });
});

describe("InterviewDetail", () => {
  it.each<Row>([
    ["session with messages and proposals", { session: sessionJson, messages: [messageJson], proposals: [cardsProposalJson] }, true],
    ["empty lists", { session: sessionJson, messages: [], proposals: [] }, true],
    ["missing messages", { session: sessionJson, proposals: [] }, false],
    ["bad message", { session: sessionJson, messages: [{ id: "x" }], proposals: [] }, false],
    ["bad session", { session: { id: SESSION_ID }, messages: [], proposals: [] }, false],
  ])("%s -> valid %s", (_label, input, ok) => {
    expect(InterviewDetail.safeParse(input).success).toBe(ok);
  });
});

describe("TurnResponse", () => {
  it.each<Row>([
    ["reply only", { reply: messageJson, proposals: [], dropped: 0 }, true],
    ["reply with proposals and drops", { reply: messageJson, proposals: [cardsProposalJson, scorecardProposalJson], dropped: 2 }, true],
    ["negative dropped", { reply: messageJson, proposals: [], dropped: -1 }, false],
    ["fractional dropped", { reply: messageJson, proposals: [], dropped: 0.5 }, false],
    ["reply as a string", { reply: "hi", proposals: [], dropped: 0 }, false],
    ["missing proposals", { reply: messageJson, dropped: 0 }, false],
    ["missing dropped", { reply: messageJson, proposals: [] }, false],
  ])("%s -> valid %s", (_label, input, ok) => {
    expect(TurnResponse.safeParse(input).success).toBe(ok);
  });
});

describe("ApiEnv", () => {
  it.each<Row>([
    ["31-char INTERNAL_TOKEN", { INTERNAL_TOKEN: "a".repeat(31) }, false],
    ["32-char INTERNAL_TOKEN", { INTERNAL_TOKEN: "a".repeat(32) }, true],
    ["no INTERNAL_TOKEN", { INTERNAL_TOKEN: undefined }, true],
    ["no AGENTS_URL", { AGENTS_URL: undefined }, true],
    ["https AGENTS_URL", { AGENTS_URL: "https://agents.example" }, true],
    ["https AGENTS_URL with a path", { AGENTS_URL: "https://agents.example/api" }, true],
    ["http localhost AGENTS_URL", { AGENTS_URL: "http://localhost:8000" }, true],
    ["http 127.0.0.1 AGENTS_URL", { AGENTS_URL: "http://127.0.0.1:8000" }, true],
    ["http remote AGENTS_URL", { AGENTS_URL: "http://agents.example" }, false],
    ["http lookalike localhost AGENTS_URL", { AGENTS_URL: "http://localhost.evil.example" }, false],
    ["http lookalike 127.0.0.1 AGENTS_URL", { AGENTS_URL: "http://127.0.0.1.evil.example" }, false],
    ["ftp AGENTS_URL", { AGENTS_URL: "ftp://agents.example" }, false],
    ["javascript AGENTS_URL", { AGENTS_URL: "javascript:alert(1)" }, false],
  ])("%s -> valid %s", (_label, env, ok) => {
    expect(ApiEnv.safeParse(env).success).toBe(ok);
  });
});

describe("RoadmapProposalPayload", () => {
  const ops = (...list: unknown[]) => ({ summary: "Change the roadmap", ops: list });
  it.each<Row>([
    ["rename plan", ops({ op: "rename_plan", name: "Backend year" }), true],
    ["move start date", ops({ op: "set_start_date", startDate: "2027-01-04" }), true],
    ["update a phase name", ops({ op: "update_phase", phase: 2, name: "DSA" }), true],
    ["update phase targets and checkpoint", ops({ op: "update_phase", phase: 1, targets: "50 problems", checkpoint: "Mock" }), true],
    ["add a phase", ops({ op: "add_phase", name: "System design" }), true],
    ["delete a phase", ops({ op: "delete_phase", phase: 3 }), true],
    ["add a week to a phase", ops({ op: "add_week", topics: "Graphs, BFS", phase: 2 }), true],
    ["add a week to the last phase", ops({ op: "add_week", topics: "Tries" }), true],
    ["update a week", ops({ op: "update_week", week: 4, topics: "Heaps" }), true],
    ["delete a week", ops({ op: "delete_week", week: 4 }), true],
    ["several ops", ops({ op: "delete_week", week: 4 }, { op: "add_phase", name: "Extra" }), true],
    ["empty strings are ignored", ops({ op: "update_phase", phase: 1, name: "Basics", targets: "", checkpoint: null }), true],
    ["update phase with no fields", ops({ op: "update_phase", phase: 1 }), false],
    ["phase 0", ops({ op: "delete_phase", phase: 0 }), false],
    ["week with empty topics", ops({ op: "update_week", week: 1, topics: " " }), false],
    ["bad start date", ops({ op: "set_start_date", startDate: "soon" }), false],
    ["unknown op", ops({ op: "drop_table" }), false],
    ["no ops", ops(), false],
    ["41 ops", ops(...Array(41).fill({ op: "delete_week", week: 1 })), false],
    ["missing summary", { ops: [{ op: "delete_week", week: 1 }] }, false],
  ])("%s -> valid %s", (_label, input, ok) => {
    expect(RoadmapProposalPayload.safeParse(input).success).toBe(ok);
  });

  it("drops empty optional fields", () => {
    const parsed = RoadmapProposalPayload.parse(ops({ op: "update_phase", phase: 1, name: "Basics", targets: "", checkpoint: null }));
    expect(parsed.ops[0]).toEqual({ op: "update_phase", phase: 1, name: "Basics" });
  });
});
