import { describe, expect, it } from "vitest";
import { timePatterns } from "./time-patterns";

type Status = "open" | "done" | "skipped";
type TaskRow = { startLocal: string | null; minutes: number; status: Status };

const done = (startLocal: string | null, minutes: number): TaskRow => ({ startLocal, minutes, status: "done" });
const START_HOURS = [0, 2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22];
const buckets = (filled: Record<number, number>) => START_HOURS.map((startHour) => ({ startHour, minutes: filled[startHour] ?? 0 }));

describe("timePatterns", () => {
  it.each<[string, TaskRow[], Record<number, number>, { startHour: number; endHour: number } | null]>([
    ["no tasks", [], {}, null],
    ["07:30 lands in 06-08", [done("07:30", 45)], { 6: 45 }, { startHour: 6, endHour: 8 }],
    ["06:00 and 07:59 share a bucket", [done("06:00", 30), done("07:59", 15)], { 6: 45 }, { startHour: 6, endHour: 8 }],
    ["00:00 and 23:59 are the first and last buckets", [done("00:00", 10), done("23:59", 20)], { 0: 10, 22: 20 }, { startHour: 22, endHour: 24 }],
    ["open and skipped tasks are ignored", [done("21:00", 30), { startLocal: "07:00", minutes: 300, status: "open" }, { startLocal: "09:00", minutes: 300, status: "skipped" }], { 20: 30 }, { startHour: 20, endHour: 22 }],
    ["untimed tasks are ignored", [done(null, 500), done("13:15", 25)], { 12: 25 }, { startHour: 12, endHour: 14 }],
    ["only untimed tasks", [done(null, 500)], {}, null],
    ["a tie goes to the earlier window", [done("18:00", 40), done("08:30", 40)], { 8: 40, 18: 40 }, { startHour: 8, endHour: 10 }],
    ["most minutes wins", [done("06:15", 30), done("07:00", 30), done("21:00", 50)], { 6: 60, 20: 50 }, { startHour: 6, endHour: 8 }],
  ])("%s", (_label, tasks, filled, bestWindow) => {
    expect(timePatterns(tasks)).toEqual({ buckets: buckets(filled), bestWindow });
  });
});
