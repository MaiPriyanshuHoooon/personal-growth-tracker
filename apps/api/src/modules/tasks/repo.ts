import { and, asc, eq, gte, inArray, lt, ne, or, sql, max, between } from "drizzle-orm";
import { z } from "zod";
import { ActivityRange, ActivityDayResponse, ActivityResponse, Task, TaskCreate, TaskMove, TaskPatch, TasksRange, TasksRangeResponse, IsoDate, TodayResponse } from "@pgt/contracts";
import { plans, tasks, tracks } from "../../db/schema.js";
import type { Db } from "../tracks/repo.js";

export type Clock = { now: () => Date };

const IST_OFFSET_MS = 330 * 60 * 1000;

export const istToday = (clock: Clock) => new Date(clock.now().getTime() + IST_OFFSET_MS).toISOString().slice(0, 10);

const DEFAULT_CAPACITY_MIN = 120;
const DAY_MS = 86_400_000;

export class DayFullError extends Error {
  constructor() {
    super("Day is full");
  }
}

const istDayStart = (isoDate: string) => new Date(Date.parse(`${isoDate}T00:00:00Z`) - IST_OFFSET_MS);
const istDayOf = (instant: Date) => new Date(instant.getTime() + IST_OFFSET_MS).toISOString().slice(0, 10);

const isUuid = (id: string) => z.uuid().safeParse(id).success;

export const createTasksRepo = (db: Db, clock: Clock) => {
  const setStatus = async (userId: string, id: string, status: "open" | "done") => {
    if (!isUuid(id)) return null;
    const [current] = await db
      .select()
      .from(tasks)
      .where(and(eq(tasks.id, id), eq(tasks.userId, userId)));
    if (!current) return null;
    if (current.status === status) return Task.parse(current);
    const now = clock.now();
    const [row] = await db
      .update(tasks)
      .set({ status, completedAt: status === "done" ? now : null, updatedAt: now })
      .where(and(eq(tasks.id, id), eq(tasks.userId, userId)))
      .returning();
    return Task.parse(row);
  };

  const rowsTouching = (userId: string, from: string, to: string) =>
    db
      .select()
      .from(tasks)
      .where(
        and(
          eq(tasks.userId, userId),
          or(
            between(tasks.plannedDate, from, to),
            and(gte(tasks.completedAt, istDayStart(from)), lt(tasks.completedAt, new Date(istDayStart(to).getTime() + DAY_MS))),
          ),
        ),
      );

  const summarise = (rows: (typeof tasks.$inferSelect)[], date: string) => {
    const done = rows.filter((row) => row.completedAt && istDayOf(row.completedAt) === date);
    return {
      date,
      doneMinutes: done.reduce((sum, row) => sum + row.minutes, 0),
      doneCount: done.length,
      plannedMinutes: rows.filter((row) => row.plannedDate === date).reduce((sum, row) => sum + row.minutes, 0),
    };
  };

  return {
    async moveTask(userId: string, id: string, input: unknown, executor: Db = db) {
      if (!isUuid(id)) return null;
      const [current] = await executor
        .select()
        .from(tasks)
        .where(and(eq(tasks.id, id), eq(tasks.userId, userId)));
      if (!current) return null;
      const { plannedDate, position } = TaskMove.parse(input);
      const sameDay = plannedDate === current.plannedDate;
      const others = and(eq(tasks.userId, userId), eq(tasks.plannedDate, plannedDate), ne(tasks.id, id), ne(tasks.status, "skipped"));
      if (!sameDay) {
        const [plan] = await executor.select({ capacity: plans.dailyCapacityMin }).from(plans).where(eq(plans.userId, userId)).orderBy(asc(plans.createdAt)).limit(1);
        const [usage] = await executor
          .select({ minutes: sql<number>`coalesce(sum(${tasks.minutes}), 0)`.mapWith(Number) })
          .from(tasks)
          .where(others);
        const used = usage!.minutes;
        if (used > 0 && used + current.minutes > (plan?.capacity ?? DEFAULT_CAPACITY_MIN)) throw new DayFullError();
      }
      const [last] = await executor
        .select({ value: max(tasks.position) })
        .from(tasks)
        .where(and(eq(tasks.userId, userId), eq(tasks.plannedDate, plannedDate), ne(tasks.id, id)));
      const append = (last?.value ?? -1) + 1;
      const target = position === undefined || position > append ? append : position;
      await executor
        .update(tasks)
        .set({ position: sql`${tasks.position} + 1` })
        .where(and(eq(tasks.userId, userId), eq(tasks.plannedDate, plannedDate), ne(tasks.id, id), gte(tasks.position, target)));
      const [row] = await executor
        .update(tasks)
        .set({
          plannedDate,
          position: target,
          originalDate: sameDay ? current.originalDate : (current.originalDate ?? current.plannedDate),
          updatedAt: clock.now(),
        })
        .where(and(eq(tasks.id, id), eq(tasks.userId, userId)))
        .returning();
      return Task.parse(row);
    },

    async updateTask(userId: string, id: string, input: unknown) {
      if (!isUuid(id)) return null;
      const { title, minutes, plannedDate, topic } = TaskPatch.parse(input);
      const [row] = await db
        .update(tasks)
        .set({ title, minutes, plannedDate, detail: topic, updatedAt: clock.now() })
        .where(and(eq(tasks.id, id), eq(tasks.userId, userId)))
        .returning();
      return row ? Task.parse(row) : null;
    },

    async ownsAll(userId: string, ids: string[]) {
      const unique = [...new Set(ids)];
      if (!unique.every(isUuid)) return false;
      const rows = await db
        .select({ id: tasks.id })
        .from(tasks)
        .where(and(eq(tasks.userId, userId), inArray(tasks.id, unique)));
      return rows.length === unique.length;
    },

    async listTasks(userId: string) {
      return db
        .select({
          plannedDate: tasks.plannedDate,
          startLocal: tasks.startLocal,
          minutes: tasks.minutes,
          status: tasks.status,
          completedAt: tasks.completedAt,
        })
        .from(tasks)
        .where(eq(tasks.userId, userId));
    },

    async getActivity(userId: string, range: unknown) {
      const { from, to } = ActivityRange.parse(range);
      const rows = await rowsTouching(userId, from, to);
      const dayCount = (Date.parse(to) - Date.parse(from)) / DAY_MS + 1;
      return ActivityResponse.parse(
        Array.from({ length: dayCount }, (_, i) => summarise(rows, new Date(Date.parse(from) + i * DAY_MS).toISOString().slice(0, 10))),
      );
    },

    async getActivityDay(userId: string, date: string) {
      const day = IsoDate.parse(date);
      const rows = await rowsTouching(userId, day, day);
      return ActivityDayResponse.parse({ day: summarise(rows, day), tasks: rows });
    },

    async createTask(userId: string, input: TaskCreate) {
      const { trackId, plannedDate, startLocal, minutes, title } = TaskCreate.parse(input);
      const [track] = await db
        .select({ id: tracks.id })
        .from(tracks)
        .where(and(eq(tracks.id, trackId), eq(tracks.userId, userId)));
      if (!track) return null;
      const [last] = await db
        .select({ value: max(tasks.position) })
        .from(tasks)
        .where(and(eq(tasks.userId, userId), eq(tasks.plannedDate, plannedDate)));
      const [row] = await db
        .insert(tasks)
        .values({ userId, trackId, plannedDate, startLocal: startLocal ?? null, minutes, title, position: (last?.value ?? -1) + 1 })
        .returning();
      return Task.parse(row);
    },

    async getToday(userId: string, date?: string) {
      const day = IsoDate.parse(date ?? istToday(clock));
      const rows = await db
        .select()
        .from(tasks)
        .where(and(eq(tasks.userId, userId), eq(tasks.plannedDate, day)))
        .orderBy(asc(tasks.startLocal), asc(tasks.position));
      const done = rows.filter((row) => row.status === "done");
      return TodayResponse.parse({
        date: day,
        tasks: rows,
        totals: {
          plannedMinutes: rows.reduce((sum, row) => sum + row.minutes, 0),
          doneMinutes: done.reduce((sum, row) => sum + row.minutes, 0),
          doneCount: done.length,
          totalCount: rows.length,
        },
      });
    },

    async getRange(userId: string, range: unknown) {
      const { from, to } = TasksRange.parse(range);
      const rows = await db
        .select()
        .from(tasks)
        .where(and(eq(tasks.userId, userId), between(tasks.plannedDate, from, to)))
        .orderBy(asc(tasks.startLocal), asc(tasks.position));
      const dayCount = (Date.parse(to) - Date.parse(from)) / DAY_MS + 1;
      return TasksRangeResponse.parse({
        days: Array.from({ length: dayCount }, (_, i) => {
          const date = new Date(Date.parse(from) + i * DAY_MS).toISOString().slice(0, 10);
          return { date, tasks: rows.filter((row) => row.plannedDate === date) };
        }),
      });
    },

    completeTask: (userId: string, id: string) => setStatus(userId, id, "done"),

    uncompleteTask: (userId: string, id: string) => setStatus(userId, id, "open"),

    async deleteTask(userId: string, id: string) {
      if (!isUuid(id)) return false;
      const deleted = await db
        .delete(tasks)
        .where(and(eq(tasks.id, id), eq(tasks.userId, userId)))
        .returning({ id: tasks.id });
      return deleted.length > 0;
    },
  };
};
