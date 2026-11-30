import { and, asc, desc, eq, gte, lte } from "drizzle-orm";
import { z } from "zod";
import {
  ExerciseCreate,
  GuitarExercise,
  PracticeSession,
  RepertoireCreate,
  RepertoireItem,
  RepertoireUpdate,
  SessionCreate,
  SessionRange,
  TempoDetail,
  TempoLog,
  TempoLogCreate,
} from "@pgt/contracts";
import { guitarExercises, practiceSessions, repertoireItems, tempoLogs } from "../../db/schema.js";
import { istToday, type Clock } from "../tasks/index.js";
import type { Db } from "../tracks/repo.js";
import { bestCleanBpm, nextTargetBpm } from "./domain/progress.js";

const isUuid = (id: string) => z.uuid().safeParse(id).success;

export const createGuitarRepo = (db: Db, clock: Clock) => {
  const findExercise = async (userId: string, id: string) => {
    if (!isUuid(id)) return null;
    const [row] = await db
      .select()
      .from(guitarExercises)
      .where(and(eq(guitarExercises.id, id), eq(guitarExercises.userId, userId)));
    return row ?? null;
  };

  return {
    async createExercise(userId: string, input: unknown) {
      const values = ExerciseCreate.parse(input);
      const [row] = await db.insert(guitarExercises).values({ ...values, userId, createdAt: clock.now() }).returning();
      return GuitarExercise.parse(row);
    },

    async listExercises(userId: string) {
      const rows = await db
        .select()
        .from(guitarExercises)
        .where(eq(guitarExercises.userId, userId))
        .orderBy(asc(guitarExercises.createdAt), asc(guitarExercises.id));
      return rows.map((row) => GuitarExercise.parse(row));
    },

    async deleteExercise(userId: string, id: string) {
      if (!isUuid(id)) return false;
      const deleted = await db
        .delete(guitarExercises)
        .where(and(eq(guitarExercises.id, id), eq(guitarExercises.userId, userId)))
        .returning({ id: guitarExercises.id });
      return deleted.length > 0;
    },

    async getTempo(userId: string, id: string) {
      const exercise = await findExercise(userId, id);
      if (!exercise) return null;
      const chronological = await db
        .select()
        .from(tempoLogs)
        .where(and(eq(tempoLogs.exerciseId, exercise.id), eq(tempoLogs.userId, userId)))
        .orderBy(asc(tempoLogs.seq));
      return TempoDetail.parse({
        exercise,
        logs: [...chronological].reverse(),
        best: bestCleanBpm(chronological),
        suggested: nextTargetBpm(chronological, exercise.targetBpm),
      });
    },

    async logTempo(userId: string, id: string, input: unknown) {
      const values = TempoLogCreate.parse(input);
      const exercise = await findExercise(userId, id);
      if (!exercise) return null;
      const [row] = await db
        .insert(tempoLogs)
        .values({ ...values, userId, exerciseId: exercise.id, loggedOn: istToday(clock), createdAt: clock.now() })
        .returning();
      return TempoLog.parse(row);
    },

    async createSong(userId: string, input: unknown) {
      const { tabUrl, ...values } = RepertoireCreate.parse(input);
      const now = clock.now();
      const [row] = await db
        .insert(repertoireItems)
        .values({ ...values, tabUrl: tabUrl ?? null, userId, createdAt: now, updatedAt: now })
        .returning();
      return RepertoireItem.parse(row);
    },

    async listSongs(userId: string) {
      const rows = await db
        .select()
        .from(repertoireItems)
        .where(eq(repertoireItems.userId, userId))
        .orderBy(asc(repertoireItems.createdAt), asc(repertoireItems.id));
      return rows.map((row) => RepertoireItem.parse(row));
    },

    async updateSong(userId: string, id: string, input: unknown) {
      const changes = RepertoireUpdate.parse(input);
      if (!isUuid(id)) return null;
      const [row] = await db
        .update(repertoireItems)
        .set({ ...changes, updatedAt: clock.now() })
        .where(and(eq(repertoireItems.id, id), eq(repertoireItems.userId, userId)))
        .returning();
      return row ? RepertoireItem.parse(row) : null;
    },

    async deleteSong(userId: string, id: string) {
      if (!isUuid(id)) return false;
      const deleted = await db
        .delete(repertoireItems)
        .where(and(eq(repertoireItems.id, id), eq(repertoireItems.userId, userId)))
        .returning({ id: repertoireItems.id });
      return deleted.length > 0;
    },

    async logSession(userId: string, input: unknown) {
      const values = SessionCreate.parse(input);
      const [row] = await db
        .insert(practiceSessions)
        .values({ ...values, userId, loggedOn: istToday(clock), createdAt: clock.now() })
        .returning();
      return PracticeSession.parse(row);
    },

    async listTempoLogs(userId: string) {
      return db
        .select({ exerciseId: tempoLogs.exerciseId, bpm: tempoLogs.bpm, clean: tempoLogs.clean, loggedOn: tempoLogs.loggedOn })
        .from(tempoLogs)
        .where(eq(tempoLogs.userId, userId))
        .orderBy(asc(tempoLogs.seq));
    },

    async listSessions(userId: string, range: unknown) {
      const { from, to } = SessionRange.parse(range);
      const rows = await db
        .select()
        .from(practiceSessions)
        .where(
          and(
            eq(practiceSessions.userId, userId),
            from ? gte(practiceSessions.loggedOn, from) : undefined,
            to ? lte(practiceSessions.loggedOn, to) : undefined,
          ),
        )
        .orderBy(desc(practiceSessions.loggedOn), desc(practiceSessions.seq));
      return rows.map((row) => PracticeSession.parse(row));
    },
  };
};
