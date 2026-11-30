import { describe, expect, it } from "vitest";
import { APPLICATION_STAGES, AiUsage, Application, ApplicationCreate, ApplicationUpdate } from "./index";

type Row = [label: string, input: unknown, ok: boolean];

const APPLICATION_ID = "abababab-abab-4bab-8bab-abababababab";
const CREATED_AT = "2026-11-30T04:00:00.000Z";
const valid = { company: "Stripe", role: "Backend engineer" };

const applicationJson = {
  id: APPLICATION_ID,
  company: "Stripe",
  role: "Backend engineer",
  stage: "applied",
  referral: "Asha",
  notes: "",
  appliedOn: "2026-11-30",
  position: 0,
  createdAt: CREATED_AT,
  updatedAt: CREATED_AT,
};

const usageJson = {
  today: { requests: 3, tokens: 265, limits: { requests: 40, tokens: 200000 } },
  byDay: [
    { date: "2026-11-29", requests: 0, tokens: 0 },
    { date: "2026-11-30", requests: 3, tokens: 265 },
  ],
  byAgent: [
    { agent: "guitar_coach", requests: 3, tokens: 265 },
    { agent: "interviewer", requests: 1, tokens: 120 },
  ],
};

describe("APPLICATION_STAGES", () => {
  it("lists the six stages in board order", () => {
    expect(APPLICATION_STAGES).toEqual(["wishlist", "applied", "screen", "interview", "offer", "rejected"]);
  });
});

describe("ApplicationCreate", () => {
  it.each<Row>([
    ["company and role", valid, true],
    ...APPLICATION_STAGES.map((stage): Row => [`stage ${stage}`, { ...valid, stage }, true]),
    ["80-char company and role", { company: "a".repeat(80), role: "b".repeat(80) }, true],
    ["120-char referral", { ...valid, referral: "a".repeat(120) }, true],
    ["2000-char notes", { ...valid, notes: "a".repeat(2000) }, true],
    ["applied on a date", { ...valid, appliedOn: "2026-11-30" }, true],
    ["empty company", { ...valid, company: "" }, false],
    ["whitespace role", { ...valid, role: "   " }, false],
    ["81-char company", { ...valid, company: "a".repeat(81) }, false],
    ["81-char role", { ...valid, role: "a".repeat(81) }, false],
    ["121-char referral", { ...valid, referral: "a".repeat(121) }, false],
    ["2001-char notes", { ...valid, notes: "a".repeat(2001) }, false],
    ["unknown stage", { ...valid, stage: "ghosted" }, false],
    ["impossible applied date", { ...valid, appliedOn: "2026-02-30" }, false],
    ["missing role", { company: "Stripe" }, false],
    ["an array", [valid], false],
  ])("%s -> valid %s", (_label, input, ok) => {
    expect(ApplicationCreate.safeParse(input).success).toBe(ok);
  });

  it("trims company and role and defaults stage, referral and notes", () => {
    expect(ApplicationCreate.parse({ company: "  Stripe ", role: " Backend engineer\n" })).toEqual({
      company: "Stripe",
      role: "Backend engineer",
      stage: "wishlist",
      referral: "",
      notes: "",
    });
  });
});

describe("ApplicationUpdate", () => {
  it.each<Row>([
    ["stage only", { stage: "interview" }, true],
    ["position only", { position: 0 }, true],
    ["stage and position", { stage: "offer", position: 3 }, true],
    ["company, role, referral and notes", { ...valid, referral: "Asha", notes: "Call back" }, true],
    ["clearing applied on", { appliedOn: null }, true],
    ["negative position", { position: -1 }, false],
    ["fractional position", { position: 1.5 }, false],
    ["position as a string", { position: "1" }, false],
    ["unknown stage", { stage: "ghosted" }, false],
    ["empty company", { company: " " }, false],
    ["2001-char notes", { notes: "a".repeat(2001) }, false],
    ["a non-object", "interview", false],
  ])("%s -> valid %s", (_label, input, ok) => {
    expect(ApplicationUpdate.safeParse(input).success).toBe(ok);
  });
});

describe("career and usage responses", () => {
  it.each<[string, { safeParse: (input: unknown) => { success: boolean } }, unknown, boolean]>([
    ["application", Application, applicationJson, true],
    ["application without an applied date", Application, { ...applicationJson, appliedOn: null }, true],
    ["application with an unknown stage", Application, { ...applicationJson, stage: "ghosted" }, false],
    ["application with a negative position", Application, { ...applicationJson, position: -1 }, false],
    ["usage", AiUsage, usageJson, true],
    ["usage with no runs", AiUsage, { today: { ...usageJson.today, requests: 0, tokens: 0 }, byDay: [], byAgent: [] }, true],
    ["usage with a bad day", AiUsage, { ...usageJson, byDay: [{ date: "30-11-2026", requests: 0, tokens: 0 }] }, false],
    ["usage with negative tokens", AiUsage, { ...usageJson, byAgent: [{ agent: "planner", requests: 1, tokens: -1 }] }, false],
    ["usage missing limits", AiUsage, { ...usageJson, today: { requests: 0, tokens: 0 } }, false],
  ])("%s -> valid %s", (_label, schema, input, ok) => {
    expect(schema.safeParse(input).success).toBe(ok);
  });

  it("coerces application timestamps to Dates", () => {
    expect(Application.parse(applicationJson).updatedAt).toBeInstanceOf(Date);
  });
});
