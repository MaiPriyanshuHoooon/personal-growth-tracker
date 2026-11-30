import { describe, expect, it } from "vitest";
import { ActivityDayResponse, ActivityRange, ActivityResponse, RescheduleRequest, TaskMove } from "./index";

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
