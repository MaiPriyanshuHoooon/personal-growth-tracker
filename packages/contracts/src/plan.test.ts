import { describe, expect, it } from "vitest";
import {
  ActivityDayResponse,
  ActivityRange,
  ActivityResponse,
  PhasePatch,
  PlanPatch,
  RescheduleRequest,
  SeedRequest,
  TaskMove,
  TaskPatch,
  WeekCreate,
  WeekPatch,
} from "./index";

type Row = [label: string, input: unknown, ok: boolean];

describe("RescheduleRequest", () => {
  it.each<Row>([
    ["no body", undefined, true],
    ["empty object", {}, true],
    ["a valid date", { date: "2026-12-01" }, true],
    ["an invalid date", { date: "2026-02-30" }, false],
    ["a date in the wrong format", { date: "01-12-2026" }, false],
    ["an array", ["2026-12-01"], false],
    ["a string", "2026-12-01", false],
  ])("%s -> %s", (_label, input, ok) => {
    expect(RescheduleRequest.safeParse(input).success).toBe(ok);
  });
});

describe("TaskMove", () => {
  it.each<Row>([
    ["a date only", { plannedDate: "2026-12-01" }, true],
    ["a date and position 0", { plannedDate: "2026-12-01", position: 0 }, true],
    ["a date and position 7", { plannedDate: "2026-12-01", position: 7 }, true],
    ["no date", { position: 0 }, false],
    ["an invalid date", { plannedDate: "2026-02-30" }, false],
    ["a negative position", { plannedDate: "2026-12-01", position: -1 }, false],
    ["a fractional position", { plannedDate: "2026-12-01", position: 1.5 }, false],
    ["a string position", { plannedDate: "2026-12-01", position: "1" }, false],
    ["an array", ["2026-12-01"], false],
    ["no body", undefined, false],
  ])("%s -> %s", (_label, input, ok) => {
    expect(TaskMove.safeParse(input).success).toBe(ok);
  });
});

describe("ActivityRange", () => {
  it.each<Row>([
    ["a single day", { from: "2026-11-30", to: "2026-11-30" }, true],
    ["a year", { from: "2025-12-01", to: "2026-11-30" }, true],
    ["exactly 400 days", { from: "2026-01-01", to: "2027-02-04" }, true],
    ["401 days", { from: "2026-01-01", to: "2027-02-05" }, false],
    ["from after to", { from: "2026-12-01", to: "2026-11-30" }, false],
    ["missing from", { to: "2026-11-30" }, false],
    ["missing to", { from: "2026-11-30" }, false],
    ["an invalid date", { from: "2026-02-30", to: "2026-03-01" }, false],
    ["a wrong format", { from: "30-11-2026", to: "2026-11-30" }, false],
  ])("%s -> %s", (_label, input, ok) => {
    expect(ActivityRange.safeParse(input).success).toBe(ok);
  });
});

describe("ActivityResponse and ActivityDayResponse", () => {
  const day = { date: "2026-11-30", doneMinutes: 30, doneCount: 1, plannedMinutes: 75 };
  const task = {
    id: "22222222-2222-4222-8222-222222222222",
    trackId: "11111111-1111-4111-8111-111111111111",
    plannedDate: "2026-11-30",
    startLocal: null,
    minutes: 30,
    title: "Active recall",
    position: 0,
    status: "done",
    completedAt: "2026-11-30T04:00:00.000Z",
    originalDate: null,
    createdAt: "2026-11-30T00:00:00.000Z",
    updatedAt: "2026-11-30T00:00:00.000Z",
  };

  it.each<Row>([
    ["a list of days", [day, { ...day, date: "2026-12-01", doneMinutes: 0, doneCount: 0 }], true],
    ["an empty list", [], true],
    ["negative minutes", [{ ...day, doneMinutes: -1 }], false],
    ["a bad date", [{ ...day, date: "2026-13-01" }], false],
    ["a missing field", [{ date: "2026-11-30", doneMinutes: 0, doneCount: 0 }], false],
  ])("ActivityResponse %s -> %s", (_label, input, ok) => {
    expect(ActivityResponse.safeParse(input).success).toBe(ok);
  });

  it.each<Row>([
    ["a day with tasks", { day, tasks: [task] }, true],
    ["a day without tasks", { day: { ...day, doneMinutes: 0, doneCount: 0, plannedMinutes: 0 }, tasks: [] }, true],
    ["a malformed task", { day, tasks: [{ id: "nope" }] }, false],
    ["no day", { tasks: [] }, false],
  ])("ActivityDayResponse %s -> %s", (_label, input, ok) => {
    expect(ActivityDayResponse.safeParse(input).success).toBe(ok);
  });
});

describe("SeedRequest", () => {
  it.each<Row>([
    ["no body", undefined, true],
    ["the default template", { template: "default" }, true],
    ["the default template with a start date", { template: "default", startDate: "2026-12-07" }, true],
    ["a blank plan of 1 week", { template: "blank", weeks: 1 }, true],
    ["a blank plan of 104 weeks", { template: "blank", weeks: 104, startDate: "2026-12-07" }, true],
    ["a blank plan of 0 weeks", { template: "blank", weeks: 0 }, false],
    ["a blank plan of 105 weeks", { template: "blank", weeks: 105 }, false],
    ["fractional weeks", { template: "blank", weeks: 2.5 }, false],
    ["string weeks", { template: "blank", weeks: "4" }, false],
    ["an unknown template", { template: "custom" }, false],
    ["an invalid start date", { template: "default", startDate: "2026-02-30" }, false],
    ["a start date in the wrong format", { template: "blank", weeks: 4, startDate: "07-12-2026" }, false],
    ["an array", [{ template: "default" }], false],
    ["a string", "default", false],
  ])("%s -> %s", (_label, input, ok) => {
    expect(SeedRequest.safeParse(input).success).toBe(ok);
  });
});

describe("PlanPatch", () => {
  it.each<Row>([
    ["a name", { name: "My roadmap" }, true],
    ["a start date", { startDate: "2026-12-07" }, true],
    ["a daily capacity", { dailyCapacityMin: 90 }, true],
    ["all fields", { name: "Mine", startDate: "2026-12-07", dailyCapacityMin: 600 }, true],
    ["an empty name", { name: "" }, false],
    ["a whitespace name", { name: "   " }, false],
    ["a name of 81 chars", { name: "a".repeat(81) }, false],
    ["an invalid start date", { startDate: "2026-02-30" }, false],
    ["a start date in the wrong format", { startDate: "07-12-2026" }, false],
    ["capacity 4", { dailyCapacityMin: 4 }, false],
    ["capacity 601", { dailyCapacityMin: 601 }, false],
    ["fractional capacity", { dailyCapacityMin: 90.5 }, false],
    ["an array", [{ name: "Mine" }], false],
    ["no body", undefined, false],
  ])("%s -> %s", (_label, input, ok) => {
    expect(PlanPatch.safeParse(input).success).toBe(ok);
  });
});

describe("PhasePatch", () => {
  it.each<Row>([
    ["a name", { name: "Foundations" }, true],
    ["targets and checkpoint", { targets: "Finish the course", checkpoint: "Ship a demo" }, true],
    ["targets of 500 chars", { targets: "a".repeat(500) }, true],
    ["an empty name", { name: "" }, false],
    ["a name of 81 chars", { name: "a".repeat(81) }, false],
    ["targets of 501 chars", { targets: "a".repeat(501) }, false],
    ["a checkpoint of 501 chars", { checkpoint: "a".repeat(501) }, false],
    ["a number name", { name: 1 }, false],
    ["no body", undefined, false],
  ])("%s -> %s", (_label, input, ok) => {
    expect(PhasePatch.safeParse(input).success).toBe(ok);
  });
});

describe("WeekCreate and WeekPatch", () => {
  it.each<Row>([
    ["topics only", { topics: "Graphs" }, true],
    ["topics of 1 char", { topics: "a" }, true],
    ["topics of 500 chars", { topics: "a".repeat(500) }, true],
    ["topics and a phase", { topics: "Graphs", phaseNumber: 2 }, true],
    ["empty topics", { topics: "" }, false],
    ["whitespace topics", { topics: "   " }, false],
    ["topics of 501 chars", { topics: "a".repeat(501) }, false],
    ["no topics", { phaseNumber: 1 }, false],
    ["phase 0", { topics: "Graphs", phaseNumber: 0 }, false],
    ["a fractional phase", { topics: "Graphs", phaseNumber: 1.5 }, false],
    ["no body", undefined, false],
  ])("WeekCreate %s -> %s", (_label, input, ok) => {
    expect(WeekCreate.safeParse(input).success).toBe(ok);
  });

  it.each<Row>([
    ["topics", { topics: "Trees" }, true],
    ["topics of 500 chars", { topics: "a".repeat(500) }, true],
    ["empty topics", { topics: "" }, false],
    ["topics of 501 chars", { topics: "a".repeat(501) }, false],
    ["no topics", {}, false],
    ["number topics", { topics: 5 }, false],
    ["no body", undefined, false],
  ])("WeekPatch %s -> %s", (_label, input, ok) => {
    expect(WeekPatch.safeParse(input).success).toBe(ok);
  });
});

describe("TaskPatch", () => {
  it.each<Row>([
    ["a title", { title: "Two pointers" }, true],
    ["minutes 5", { minutes: 5 }, true],
    ["minutes 600", { minutes: 600 }, true],
    ["a planned date", { plannedDate: "2026-12-03" }, true],
    ["a topic", { topic: "Sliding window" }, true],
    ["all fields", { title: "Graphs", minutes: 45, plannedDate: "2026-12-03", topic: "BFS" }, true],
    ["an empty title", { title: "" }, false],
    ["a title of 121 chars", { title: "a".repeat(121) }, false],
    ["minutes 4", { minutes: 4 }, false],
    ["minutes 601", { minutes: 601 }, false],
    ["fractional minutes", { minutes: 30.5 }, false],
    ["string minutes", { minutes: "30" }, false],
    ["an invalid planned date", { plannedDate: "2026-02-30" }, false],
    ["a planned date in the wrong format", { plannedDate: "03-12-2026" }, false],
    ["a topic of 501 chars", { topic: "a".repeat(501) }, false],
    ["an array", [{ title: "x" }], false],
    ["no body", undefined, false],
  ])("%s -> %s", (_label, input, ok) => {
    expect(TaskPatch.safeParse(input).success).toBe(ok);
  });
});
