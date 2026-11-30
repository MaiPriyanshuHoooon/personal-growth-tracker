import { and, asc, eq, max } from "drizzle-orm";
import { z } from "zod";
import { Task, TaskCreate, IsoDate, TodayResponse } from "@pgt/contracts";
import { tasks, tracks } from "../../db/schema.js";
import type { Db } from "../tracks/repo.js";

export type Clock = { now: () => Date };

const IST_OFFSET_MS = 330 * 60 * 1000;

export const istToday = (clock: Clock) => new Date(clock.now().getTime() + IST_OFFSET_MS).toISOString().slice(0, 10);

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

  return {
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
