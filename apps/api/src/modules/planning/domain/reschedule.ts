import { addDays } from "./dates.js";

export type ScheduledTask = {
  id: string;
  plannedDate: string;
  minutes: number;
  position: number;
  status: "open" | "done" | "skipped";
  originalDate: string | null;
};

export type RescheduleOptions = { today: string; capacityMinutes: number; restDays: readonly string[] };

const byPlan = (a: ScheduledTask, b: ScheduledTask) =>
  a.plannedDate.localeCompare(b.plannedDate) || a.position - b.position;

export const reschedule = (tasks: readonly ScheduledTask[], { today, capacityMinutes, restDays }: RescheduleOptions) => {
  const rest = new Set(restDays);
  const days = new Map<string, { used: number; nextPosition: number }>();
  const dayAt = (date: string) => days.get(date) ?? days.set(date, { used: 0, nextPosition: 0 }).get(date)!;

  for (const task of tasks) {
    if (task.status !== "done" || task.plannedDate < today) continue;
    const day = dayAt(task.plannedDate);
    day.used += task.minutes;
    day.nextPosition = Math.max(day.nextPosition, task.position + 1);
  }

  const placed = new Map<string, ScheduledTask>();
  let cursor = today;
  for (const task of tasks.filter((t) => t.status === "open").sort(byPlan)) {
    let date = task.plannedDate > cursor ? task.plannedDate : cursor;
    while (rest.has(date) || (dayAt(date).used > 0 && dayAt(date).used + task.minutes > capacityMinutes)) {
      date = addDays(date, 1);
    }
    const day = dayAt(date);
    day.used += task.minutes;
    const moved = date !== task.plannedDate;
    placed.set(task.id, {
      ...task,
      plannedDate: date,
      position: day.nextPosition++,
      originalDate: moved ? (task.originalDate ?? task.plannedDate) : task.originalDate,
    });
    cursor = date;
  }

  return tasks.map((task) => placed.get(task.id) ?? task);
};
