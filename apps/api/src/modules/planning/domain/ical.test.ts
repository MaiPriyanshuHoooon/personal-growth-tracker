import { describe, expect, it } from "vitest";
import { toIcs, type IcsTask } from "./ical.js";

const NOW = new Date("2026-11-30T04:00:00.000Z");
const ID = "22222222-2222-4222-8222-222222222222";

const task = (extra: Partial<IcsTask> = {}): IcsTask => ({
  id: ID,
  title: "Active recall",
  plannedDate: "2026-11-30",
  startLocal: null,
  minutes: 30,
  ...extra,
});

const unfold = (ics: string) => ics.replace(/\r\n /g, "");
const physicalLines = (ics: string) => ics.split("\r\n").slice(0, -1);
const events = (ics: string) => unfold(ics).match(/BEGIN:VEVENT\r\n[\s\S]*?END:VEVENT/g) ?? [];
const linesOf = (block: string) => block.split("\r\n");
const octets = (line: string) => new TextEncoder().encode(line).length;
const isWholeUtf8 = (line: string) => new TextDecoder("utf-8", { fatal: true }).decode(new TextEncoder().encode(line)) === line;

describe("toIcs: calendar wrapper", () => {
  it.each([
    ["no tasks", [], 0],
    ["one task", [task()], 1],
    ["three tasks", [task(), task({ id: "33333333-3333-4333-8333-333333333333" }), task({ id: "44444444-4444-4444-8444-444444444444" })], 3],
  ])("%s gives a VCALENDAR with %i VEVENTs", (_label, tasks, count) => {
    const ics = toIcs(tasks, NOW);
    expect(ics.startsWith("BEGIN:VCALENDAR\r\nVERSION:2.0\r\n")).toBe(true);
    expect(ics.endsWith("END:VCALENDAR\r\n")).toBe(true);
    expect(linesOf(unfold(ics)).some((l) => l.startsWith("PRODID:"))).toBe(true);
    expect(events(ics)).toHaveLength(count);
  });

  it.each([
    ["no tasks", [] as IcsTask[]],
    ["a timed and an all-day task", [task({ startLocal: "07:30" }), task({ id: "33333333-3333-4333-8333-333333333333", title: "a\nb" })]],
  ])("uses CRLF line endings only with %s", (_label, tasks) => {
    const ics = toIcs(tasks, NOW);
    expect(ics.replace(/\r\n/g, "").includes("\n")).toBe(false);
    expect(ics.replace(/\r\n/g, "").includes("\r")).toBe(false);
  });

  it("declares the Asia/Kolkata timezone when a task is timed", () => {
    const ics = unfold(toIcs([task({ startLocal: "07:30" })], NOW));
    expect(ics).toMatch(/BEGIN:VTIMEZONE\r\nTZID:Asia\/Kolkata\r\n[\s\S]*TZOFFSETTO:\+0530[\s\S]*END:VTIMEZONE/);
  });
});

describe("toIcs: events", () => {
  it.each([
    [
      "timed task uses TZID=Asia/Kolkata local time and a duration",
      task({ startLocal: "07:30", minutes: 30 }),
      ["DTSTART;TZID=Asia/Kolkata:20261130T073000", "DURATION:PT30M"],
    ],
    ["timed task at midnight", task({ startLocal: "00:00", minutes: 75 }), ["DTSTART;TZID=Asia/Kolkata:20261130T000000", "DURATION:PT75M"]],
    ["untimed task is all-day", task(), ["DTSTART;VALUE=DATE:20261130", "DTEND;VALUE=DATE:20261201"]],
    ["all-day across a year end", task({ plannedDate: "2026-12-31" }), ["DTSTART;VALUE=DATE:20261231", "DTEND;VALUE=DATE:20270101"]],
    ["all-day across a leap day", task({ plannedDate: "2028-02-28" }), ["DTSTART;VALUE=DATE:20280228", "DTEND;VALUE=DATE:20280229"]],
    ["UID is the task id at mypersonalgrowth", task(), [`UID:${ID}@mypersonalgrowth`]],
    ["DTSTAMP is the given instant in UTC", task(), ["DTSTAMP:20261130T040000Z"]],
    ["SUMMARY is the title", task({ title: "Mock interview" }), ["SUMMARY:Mock interview"]],
    ["commas and semicolons are escaped", task({ title: "DSA, backend; design" }), ["SUMMARY:DSA\\, backend\\; design"]],
    ["backslashes are escaped first", task({ title: "C:\\path\\n" }), ["SUMMARY:C:\\\\path\\\\n"]],
    ["LF becomes \\n", task({ title: "line one\nline two" }), ["SUMMARY:line one\\nline two"]],
    ["CRLF becomes a single \\n", task({ title: "line one\r\nline two" }), ["SUMMARY:line one\\nline two"]],
    ["colons are left alone", task({ title: "Week 1: LLMs" }), ["SUMMARY:Week 1: LLMs"]],
  ])("%s", (_label, input, expected) => {
    const [event] = events(toIcs([input], NOW));
    const lines = linesOf(event!);
    for (const line of expected) expect(lines).toContain(line);
  });

  it.each([
    ["timed", task({ startLocal: "07:30" }), /^DTSTART;TZID=Asia\/Kolkata:\d{8}T\d{6}$/],
    ["all-day", task(), /^DTSTART;VALUE=DATE:\d{8}$/],
  ])("%s DTSTART never carries a UTC Z suffix", (_label, input, pattern) => {
    const [event] = events(toIcs([input], NOW));
    const dtstart = linesOf(event!).filter((l) => l.startsWith("DTSTART"));
    expect(dtstart).toHaveLength(1);
    expect(dtstart[0]).toMatch(pattern);
  });

  it("all-day events have no DURATION and timed events have no DTEND", () => {
    const [allDay, timed] = events(toIcs([task(), task({ id: "33333333-3333-4333-8333-333333333333", startLocal: "09:00" })], NOW));
    expect(linesOf(allDay!).some((l) => l.startsWith("DURATION"))).toBe(false);
    expect(linesOf(timed!).some((l) => l.startsWith("DTEND"))).toBe(false);
  });

  it("is deterministic and keeps the UID stable across calls", () => {
    const tasks = [task(), task({ id: "33333333-3333-4333-8333-333333333333", startLocal: "07:30" })];
    expect(toIcs(tasks, NOW)).toBe(toIcs(tasks, NOW));
    const uids = (ics: string) => linesOf(unfold(ics)).filter((l) => l.startsWith("UID:"));
    expect(uids(toIcs(tasks, new Date("2027-01-01T00:00:00.000Z")))).toEqual(uids(toIcs(tasks, NOW)));
  });
});

describe("toIcs: line folding", () => {
  it.each([
    ["ASCII", "a".repeat(200)],
    ["two-byte characters", "é".repeat(100)],
    ["three-byte characters", "म".repeat(80)],
    ["four-byte emoji", "🎸".repeat(40)],
    ["mixed with escapes", `${"Ünïcödé, ".repeat(12)}🎸; done`],
    ["exactly 75 octets with the property name", "a".repeat(75 - "SUMMARY:".length)],
  ])("%s: every line is at most 75 octets, whole UTF-8, and unfolds back", (_label, title) => {
    const ics = toIcs([task({ title })], NOW);
    for (const line of physicalLines(ics)) {
      expect(octets(line), line).toBeLessThanOrEqual(75);
      expect(isWholeUtf8(line), line).toBe(true);
    }
    const escaped = title.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,");
    expect(linesOf(unfold(ics))).toContain(`SUMMARY:${escaped}`);
  });

  it.each([
    ["74 octets", 74, false],
    ["75 octets", 75, false],
    ["76 octets", 76, true],
  ])("a SUMMARY line of %s is folded: %s", (_label, length, folded) => {
    const ics = toIcs([task({ title: "a".repeat(length - "SUMMARY:".length) })], NOW);
    const lines = physicalLines(ics);
    const at = lines.findIndex((l) => l.startsWith("SUMMARY:"));
    expect(lines[at + 1]!.startsWith(" ")).toBe(folded);
  });

  it("continuation lines start with exactly one space", () => {
    const lines = physicalLines(toIcs([task({ title: "b".repeat(300) })], NOW));
    const continuations = lines.filter((l) => l.startsWith(" "));
    expect(continuations.length).toBeGreaterThanOrEqual(4);
    for (const line of continuations) expect(line[1]).toBe("b");
  });
});
