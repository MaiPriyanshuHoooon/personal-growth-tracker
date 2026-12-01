import { describe, expect, it } from "vitest";
import {
  COACH_AGENTS,
  CoachAgent,
  CoachMessage,
  CoachThread,
  CoachTurnResponse,
  EXERCISE_KINDS,
  ExerciseCreate,
  GuitarExercise,
  GuitarPlanPayload,
  PracticeSession,
  Proposal,
  REPERTOIRE_STATUSES,
  RepertoireCreate,
  RepertoireItem,
  RepertoireUpdate,
  SessionCreate,
  SessionRange,
  TempoDetail,
  TempoLog,
  TempoLogCreate,
} from "./index";

type Row = [label: string, input: unknown, ok: boolean];

const EXERCISE_ID = "77777777-7777-4777-8777-777777777777";
const LOG_ID = "88888888-8888-4888-8888-888888888888";
const ITEM_ID = "99999999-9999-4999-8999-999999999999";
const MESSAGE_ID = "55555555-5555-4555-8555-555555555555";
const PROPOSAL_ID = "66666666-6666-4666-8666-666666666666";
const CREATED_AT = "2026-11-30T04:00:00.000Z";

const exerciseJson = { id: EXERCISE_ID, name: "Spider walk", kind: "technique", targetBpm: 120, createdAt: CREATED_AT };
const logJson = { id: LOG_ID, exerciseId: EXERCISE_ID, bpm: 80, clean: true, loggedOn: "2026-11-30", createdAt: CREATED_AT };
const itemJson = {
  id: ITEM_ID,
  title: "Blackbird",
  artist: "The Beatles",
  status: "learning",
  tabUrl: "https://tabs.example.com/blackbird",
  createdAt: CREATED_AT,
  updatedAt: CREATED_AT,
};
const sessionJson = { id: LOG_ID, minutes: 25, note: "Scales", loggedOn: "2026-11-30", createdAt: CREATED_AT };
const coachMessageJson = { id: MESSAGE_ID, agent: "guitar_coach", role: "model", text: "What is your level?", createdAt: CREATED_AT };

const day = { offset: 0, title: "Chromatic warm-up", minutes: 15 };
const week = { week: 1, days: [day] };
const plan = { weeks: [week] };

const move = { taskId: EXERCISE_ID, date: "2026-12-05" };
const metric = { label: "Minutes", type: "duration" };
const trackPayload = { name: "Rust", template: "skill", metrics: [metric] };
const applicationPayload = { company: "Stripe", role: "Backend engineer", stage: "applied" };

const planProposalJson = {
  id: PROPOSAL_ID,
  sourceSessionId: null,
  agent: "guitar_coach",
  kind: "plan",
  payload: plan,
  status: "pending",
  createdAt: CREATED_AT,
  decidedAt: null,
};

describe("ExerciseCreate", () => {
  const valid = { name: "Spider walk", kind: "technique", targetBpm: 120 };

  it("lists the four exercise kinds", () => {
    expect(EXERCISE_KINDS).toEqual(["rhythm", "lead", "chords", "technique"]);
  });

  it.each<Row>([
    ["a technique exercise", valid, true],
    ...EXERCISE_KINDS.map((kind): Row => [kind, { ...valid, kind }, true]),
    ["one-char name", { ...valid, name: "a" }, true],
    ["80-char name", { ...valid, name: "a".repeat(80) }, true],
    ["target 20", { ...valid, targetBpm: 20 }, true],
    ["target 300", { ...valid, targetBpm: 300 }, true],
    ["empty name", { ...valid, name: "" }, false],
    ["whitespace name", { ...valid, name: "   " }, false],
    ["81-char name", { ...valid, name: "a".repeat(81) }, false],
    ["unknown kind", { ...valid, kind: "sweep" }, false],
    ["target 19", { ...valid, targetBpm: 19 }, false],
    ["target 301", { ...valid, targetBpm: 301 }, false],
    ["fractional target", { ...valid, targetBpm: 100.5 }, false],
    ["target as a string", { ...valid, targetBpm: "120" }, false],
    ["missing target", { name: "Spider walk", kind: "technique" }, false],
    ["an array", [valid], false],
  ])("%s -> valid %s", (_label, input, ok) => {
    expect(ExerciseCreate.safeParse(input).success).toBe(ok);
  });

  it("trims the name", () => {
    expect(ExerciseCreate.parse({ ...valid, name: "  Spider walk \n" }).name).toBe("Spider walk");
  });
});

describe("TempoLogCreate", () => {
  it.each<Row>([
    ["clean at 80", { bpm: 80, clean: true }, true],
    ["unclean at 80", { bpm: 80, clean: false }, true],
    ["bpm 20", { bpm: 20, clean: true }, true],
    ["bpm 300", { bpm: 300, clean: true }, true],
    ["bpm 19", { bpm: 19, clean: true }, false],
    ["bpm 301", { bpm: 301, clean: true }, false],
    ["fractional bpm", { bpm: 80.5, clean: true }, false],
    ["bpm as a string", { bpm: "80", clean: true }, false],
    ["clean as a string", { bpm: 80, clean: "yes" }, false],
    ["missing clean", { bpm: 80 }, false],
    ["missing bpm", { clean: true }, false],
  ])("%s -> valid %s", (_label, input, ok) => {
    expect(TempoLogCreate.safeParse(input).success).toBe(ok);
  });
});

describe("RepertoireCreate", () => {
  const valid = { title: "Blackbird", artist: "The Beatles" };

  it("lists the three repertoire statuses", () => {
    expect(REPERTOIRE_STATUSES).toEqual(["learning", "polishing", "performance_ready"]);
  });

  it.each<Row>([
    ["title and artist", valid, true],
    ["title only", { title: "Blackbird" }, true],
    ["empty artist", { ...valid, artist: "" }, true],
    ["120-char title", { ...valid, title: "a".repeat(120) }, true],
    ["80-char artist", { ...valid, artist: "a".repeat(80) }, true],
    ...REPERTOIRE_STATUSES.map((status): Row => [status, { ...valid, status }, true]),
    ["an https tab url", { ...valid, tabUrl: "https://tabs.example.com/blackbird" }, true],
    ["empty title", { ...valid, title: "" }, false],
    ["whitespace title", { ...valid, title: "   " }, false],
    ["121-char title", { ...valid, title: "a".repeat(121) }, false],
    ["81-char artist", { ...valid, artist: "a".repeat(81) }, false],
    ["unknown status", { ...valid, status: "mastered" }, false],
    ["an http tab url", { ...valid, tabUrl: "http://tabs.example.com/blackbird" }, false],
    ["a javascript tab url", { ...valid, tabUrl: "javascript:alert(1)" }, false],
    ["a data tab url", { ...valid, tabUrl: "data:text/html,hi" }, false],
    ["a relative tab url", { ...valid, tabUrl: "/tabs/blackbird" }, false],
    ["not a url", { ...valid, tabUrl: "blackbird" }, false],
    ["missing title", { artist: "The Beatles" }, false],
  ])("%s -> valid %s", (_label, input, ok) => {
    expect(RepertoireCreate.safeParse(input).success).toBe(ok);
  });

  it("defaults status to learning and artist to empty", () => {
    expect(RepertoireCreate.parse({ title: "  Blackbird " })).toMatchObject({ title: "Blackbird", artist: "", status: "learning" });
  });
});

describe("RepertoireUpdate", () => {
  it.each<Row>([
    ["status only", { status: "polishing" }, true],
    ["title only", { title: "Yesterday" }, true],
    ["artist only", { artist: "" }, true],
    ["an https tab url", { tabUrl: "https://tabs.example.com/yesterday" }, true],
    ["clearing the tab url", { tabUrl: null }, true],
    ["everything", { status: "performance_ready", title: "Yesterday", artist: "The Beatles", tabUrl: "https://x.example.com/t" }, true],
    ["unknown status", { status: "done" }, false],
    ["empty title", { title: "" }, false],
    ["an http tab url", { tabUrl: "http://tabs.example.com/yesterday" }, false],
    ["a javascript tab url", { tabUrl: "javascript:alert(1)" }, false],
    ["a JavaScript tab url in mixed case", { tabUrl: "JavaScript:alert(1)" }, false],
    ["a non-object", "polishing", false],
  ])("%s -> valid %s", (_label, input, ok) => {
    expect(RepertoireUpdate.safeParse(input).success).toBe(ok);
  });
});

describe("SessionCreate", () => {
  it.each<Row>([
    ["25 minutes", { minutes: 25 }, true],
    ["with a note", { minutes: 25, note: "Scales and chords" }, true],
    ["1 minute", { minutes: 1 }, true],
    ["600 minutes", { minutes: 600 }, true],
    ["500-char note", { minutes: 25, note: "a".repeat(500) }, true],
    ["0 minutes", { minutes: 0 }, false],
    ["601 minutes", { minutes: 601 }, false],
    ["fractional minutes", { minutes: 2.5 }, false],
    ["minutes as a string", { minutes: "25" }, false],
    ["501-char note", { minutes: 25, note: "a".repeat(501) }, false],
    ["missing minutes", { note: "Scales" }, false],
  ])("%s -> valid %s", (_label, input, ok) => {
    expect(SessionCreate.safeParse(input).success).toBe(ok);
  });

  it("defaults the note to empty", () => {
    expect(SessionCreate.parse({ minutes: 25 })).toEqual({ minutes: 25, note: "" });
  });
});

describe("SessionRange", () => {
  it.each<Row>([
    ["no bounds", {}, true],
    ["from and to", { from: "2026-11-01", to: "2026-11-30" }, true],
    ["same day", { from: "2026-11-30", to: "2026-11-30" }, true],
    ["from only", { from: "2026-11-01" }, true],
    ["from after to", { from: "2026-12-01", to: "2026-11-30" }, false],
    ["impossible date", { from: "2026-02-30" }, false],
    ["not a date", { to: "today" }, false],
  ])("%s -> valid %s", (_label, input, ok) => {
    expect(SessionRange.safeParse(input).success).toBe(ok);
  });
});

describe("GuitarPlanPayload", () => {
  it.each<Row>([
    ["one week, one day", plan, true],
    ["four weeks", { weeks: [1, 2, 3, 4].map((n) => ({ week: n, days: [{ ...day, offset: (n - 1) * 7 }] })) }, true],
    ["offset 27", { weeks: [{ week: 4, days: [{ ...day, offset: 27 }] }] }, true],
    ["5 minutes", { weeks: [{ ...week, days: [{ ...day, minutes: 5 }] }] }, true],
    ["120 minutes", { weeks: [{ ...week, days: [{ ...day, minutes: 120 }] }] }, true],
    ["seven days in a week", { weeks: [{ week: 1, days: Array.from({ length: 7 }, (_, offset) => ({ ...day, offset })) }] }, true],
    ["28 days in a week", { weeks: [{ week: 1, days: Array.from({ length: 28 }, (_, offset) => ({ ...day, offset })) }] }, true],
    ["29 days in a week", { weeks: [{ week: 1, days: Array.from({ length: 29 }, (_, offset) => ({ ...day, offset: offset % 28 })) }] }, false],
    ["no weeks", { weeks: [] }, false],
    ["five weeks", { weeks: [1, 2, 3, 4, 4].map((n) => ({ week: n, days: [day] })) }, false],
    ["week 0", { weeks: [{ ...week, week: 0 }] }, false],
    ["week 5", { weeks: [{ ...week, week: 5 }] }, false],
    ["a week with no days", { weeks: [{ week: 1, days: [] }] }, false],
    ["offset -1", { weeks: [{ ...week, days: [{ ...day, offset: -1 }] }] }, false],
    ["offset 28", { weeks: [{ ...week, days: [{ ...day, offset: 28 }] }] }, false],
    ["fractional offset", { weeks: [{ ...week, days: [{ ...day, offset: 1.5 }] }] }, false],
    ["4 minutes", { weeks: [{ ...week, days: [{ ...day, minutes: 4 }] }] }, false],
    ["121 minutes", { weeks: [{ ...week, days: [{ ...day, minutes: 121 }] }] }, false],
    ["empty title", { weeks: [{ ...week, days: [{ ...day, title: "" }] }] }, false],
    ["121-char title", { weeks: [{ ...week, days: [{ ...day, title: "a".repeat(121) }] }] }, false],
    ["missing title", { weeks: [{ ...week, days: [{ offset: 0, minutes: 15 }] }] }, false],
    ["weeks not an array", { weeks: "four" }, false],
    ["missing weeks", {}, false],
  ])("%s -> valid %s", (_label, input, ok) => {
    expect(GuitarPlanPayload.safeParse(input).success).toBe(ok);
  });
});

describe("CoachAgent", () => {
  it("allowlists the six coach agents", () => {
    expect(COACH_AGENTS).toEqual(["guitar_coach", "planner", "skill_architect", "revision_coach", "insights_analyst", "career_coach"]);
  });

  it.each<Row>([
    ["guitar_coach", "guitar_coach", true],
    ...["planner", "skill_architect", "revision_coach", "insights_analyst", "career_coach"].map((agent): Row => [agent, agent, true]),
    ["chat", "chat", false],
    ["interviewer", "interviewer", false],
    ["uppercase", "GUITAR_COACH", false],
    ["empty", "", false],
    ["a number", 1, false],
  ])("%s -> valid %s", (_label, input, ok) => {
    expect(CoachAgent.safeParse(input).success).toBe(ok);
  });
});

describe("guitar responses", () => {
  it.each<[string, { safeParse: (input: unknown) => { success: boolean } }, unknown, boolean]>([
    ["exercise", GuitarExercise, exerciseJson, true],
    ["exercise with unknown kind", GuitarExercise, { ...exerciseJson, kind: "sweep" }, false],
    ["tempo log", TempoLog, logJson, true],
    ["tempo log with a bad date", TempoLog, { ...logJson, loggedOn: "30-11-2026" }, false],
    ["tempo detail", TempoDetail, { exercise: exerciseJson, logs: [logJson], best: 80, suggested: 85 }, true],
    ["tempo detail with no logs", TempoDetail, { exercise: exerciseJson, logs: [], best: null, suggested: null }, true],
    ["tempo detail missing suggested", TempoDetail, { exercise: exerciseJson, logs: [], best: null }, false],
    ["repertoire item", RepertoireItem, itemJson, true],
    ["repertoire item without a tab", RepertoireItem, { ...itemJson, tabUrl: null }, true],
    ["repertoire item with unknown status", RepertoireItem, { ...itemJson, status: "mastered" }, false],
    ["practice session", PracticeSession, sessionJson, true],
    ["practice session with 0 minutes", PracticeSession, { ...sessionJson, minutes: 0 }, false],
    ["coach message", CoachMessage, coachMessageJson, true],
    ["coach message with a system role", CoachMessage, { ...coachMessageJson, role: "system" }, false],
    ["coach message for an unknown agent", CoachMessage, { ...coachMessageJson, agent: "hacker" }, false],
    ["coach thread", CoachThread, { messages: [coachMessageJson], proposals: [planProposalJson] }, true],
    ["empty coach thread", CoachThread, { messages: [], proposals: [] }, true],
    ["coach thread missing proposals", CoachThread, { messages: [] }, false],
    ["coach turn", CoachTurnResponse, { reply: coachMessageJson, proposals: [planProposalJson], dropped: 1 }, true],
    ["coach turn with negative dropped", CoachTurnResponse, { reply: coachMessageJson, proposals: [], dropped: -1 }, false],
  ])("%s -> valid %s", (_label, schema, input, ok) => {
    expect(schema.safeParse(input).success).toBe(ok);
  });

  it("coerces coach message timestamps to Dates", () => {
    expect(CoachMessage.parse(coachMessageJson).createdAt).toBeInstanceOf(Date);
  });
});

describe("Proposal with an agent and a plan", () => {
  it.each<Row>([
    ["a guitar coach plan", planProposalJson, true],
    ["an interviewer proposal", { ...planProposalJson, agent: "interviewer" }, true],
    ["an unknown agent", { ...planProposalJson, agent: "hacker" }, false],
    ["a plan with no weeks", { ...planProposalJson, payload: { weeks: [] } }, false],
    ["a plan with offset 28", { ...planProposalJson, payload: { weeks: [{ ...week, days: [{ ...day, offset: 28 }] }] } }, false],
    ...["planner", "skill_architect", "revision_coach", "insights_analyst", "career_coach"].map((agent): Row => [`agent ${agent}`, { ...planProposalJson, agent }, true]),
    ["a reschedule", { ...planProposalJson, agent: "planner", kind: "reschedule", payload: { moves: [move] } }, true],
    ["a reschedule of 50 moves", { ...planProposalJson, kind: "reschedule", payload: { moves: Array(50).fill(move) } }, true],
    ["a reschedule of no moves", { ...planProposalJson, kind: "reschedule", payload: { moves: [] } }, false],
    ["a reschedule of 51 moves", { ...planProposalJson, kind: "reschedule", payload: { moves: Array(51).fill(move) } }, false],
    ["a reschedule with a bad task id", { ...planProposalJson, kind: "reschedule", payload: { moves: [{ ...move, taskId: "nope" }] } }, false],
    ["a reschedule with a bad date", { ...planProposalJson, kind: "reschedule", payload: { moves: [{ ...move, date: "2026-02-30" }] } }, false],
    ["a track", { ...planProposalJson, agent: "skill_architect", kind: "track", payload: trackPayload }, true],
    ["a track with no metrics", { ...planProposalJson, kind: "track", payload: { ...trackPayload, metrics: [] } }, true],
    ["a track with 8 metrics", { ...planProposalJson, kind: "track", payload: { ...trackPayload, metrics: Array(8).fill(metric) } }, true],
    ["a track with 9 metrics", { ...planProposalJson, kind: "track", payload: { ...trackPayload, metrics: Array(9).fill(metric) } }, false],
    ["a track with an unknown template", { ...planProposalJson, kind: "track", payload: { ...trackPayload, template: "hobby" } }, false],
    ["a track with an empty name", { ...planProposalJson, kind: "track", payload: { ...trackPayload, name: " " } }, false],
    ["a track with an unknown metric type", { ...planProposalJson, kind: "track", payload: { ...trackPayload, metrics: [{ ...metric, type: "percent" }] } }, false],
    ["a track with a 41-char metric label", { ...planProposalJson, kind: "track", payload: { ...trackPayload, metrics: [{ ...metric, label: "a".repeat(41) }] } }, false],
    ["an application", { ...planProposalJson, agent: "career_coach", kind: "application", payload: applicationPayload }, true],
    ["an application with an unknown stage", { ...planProposalJson, kind: "application", payload: { ...applicationPayload, stage: "ghosted" } }, false],
    ["an application with an 81-char company", { ...planProposalJson, kind: "application", payload: { ...applicationPayload, company: "a".repeat(81) } }, false],
    ["an application missing role", { ...planProposalJson, kind: "application", payload: { company: "Stripe", stage: "applied" } }, false],
    ["a track kind with an application payload", { ...planProposalJson, kind: "track", payload: applicationPayload }, false],
  ])("%s -> valid %s", (_label, input, ok) => {
    expect(Proposal.safeParse(input).success).toBe(ok);
  });

  it("keeps the agent", () => {
    expect(Proposal.parse(planProposalJson).agent).toBe("guitar_coach");
  });

  it("defaults a missing agent to interviewer", () => {
    const withoutAgent: Record<string, unknown> = { ...planProposalJson };
    delete withoutAgent.agent;
    expect(Proposal.parse(withoutAgent).agent).toBe("interviewer");
  });
});
