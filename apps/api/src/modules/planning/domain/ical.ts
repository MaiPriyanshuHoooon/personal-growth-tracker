import { addDays } from "./dates.js";

export type IcsTask = { id: string; title: string; plannedDate: string; startLocal: string | null; minutes: number };

const MAX_LINE_OCTETS = 75;
const encoder = new TextEncoder();

const compactDate = (isoDate: string) => isoDate.replaceAll("-", "");

const compactInstant = (instant: Date) => instant.toISOString().replace(/[-:]|\.\d{3}/g, "");

const escapeText = (text: string) =>
  text.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r\n|\r|\n/g, "\\n");

const fold = (line: string) => {
  const parts: string[] = [];
  let current = "";
  let used = 0;
  for (const char of line) {
    const size = encoder.encode(char).length;
    if (used + size > MAX_LINE_OCTETS) {
      parts.push(current);
      current = " ";
      used = 1;
    }
    current += char;
    used += size;
  }
  parts.push(current);
  return parts.join("\r\n");
};

const eventLines = (task: IcsTask, stamp: string) => [
  "BEGIN:VEVENT",
  `UID:${task.id}@mypersonalgrowth`,
  `DTSTAMP:${stamp}`,
  ...(task.startLocal
    ? [`DTSTART;TZID=Asia/Kolkata:${compactDate(task.plannedDate)}T${task.startLocal.replace(":", "")}00`, `DURATION:PT${task.minutes}M`]
    : [`DTSTART;VALUE=DATE:${compactDate(task.plannedDate)}`, `DTEND;VALUE=DATE:${compactDate(addDays(task.plannedDate, 1))}`]),
  `SUMMARY:${escapeText(task.title)}`,
  "END:VEVENT",
];

export const toIcs = (tasks: IcsTask[], now: Date) => {
  const stamp = compactInstant(now);
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//mypersonalgrowth//planner//EN",
    "BEGIN:VTIMEZONE",
    "TZID:Asia/Kolkata",
    "BEGIN:STANDARD",
    "DTSTART:19700101T000000",
    "TZOFFSETFROM:+0530",
    "TZOFFSETTO:+0530",
    "TZNAME:IST",
    "END:STANDARD",
    "END:VTIMEZONE",
    ...tasks.flatMap((task) => eventLines(task, stamp)),
    "END:VCALENDAR",
  ];
  return lines.map(fold).join("\r\n") + "\r\n";
};
