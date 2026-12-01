import { and, eq } from "drizzle-orm";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { z } from "zod";
import { MetricCreate, MetricDefinition, Track, TrackCreate, TrackUpdate } from "@pgt/contracts";
import type * as schema from "../../db/schema.js";
import { metricDefinitions, tracks } from "../../db/schema.js";
import { pgErrorCode } from "../../db/pg-error.js";

export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;

const TEMPLATE_METRICS: Record<TrackCreate["template"], { key: string; label: string; type: string; unit: string | null }[]> = {
  course: [
    { key: "time", label: "Time", type: "duration", unit: "minutes" },
    { key: "lessons", label: "Lessons", type: "count", unit: "lessons" },
  ],
  skill: [
    { key: "time", label: "Time", type: "duration", unit: "minutes" },
    { key: "rating", label: "Rating", type: "rating", unit: null },
  ],
  habit: [{ key: "done", label: "Done", type: "boolean", unit: null }],
  reading: [{ key: "pages", label: "Pages", type: "count", unit: "pages" }],
  project: [{ key: "time", label: "Time", type: "duration", unit: "minutes" }],
  blank: [],
};

const slugOf = (label: string) =>
  label
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

export class DuplicateMetricError extends Error {}

export class TrackHasTasksError extends Error {}

const FOREIGN_KEY_VIOLATION = "23503";

const isUuid = (id: string) => z.uuid().safeParse(id).success;

export const createTracksRepo = (db: Db) => {
  const assertOwnParent = async (userId: string, parentId: string) => {
    const [parent] = await db
      .select({ id: tracks.id })
      .from(tracks)
      .where(and(eq(tracks.id, parentId), eq(tracks.userId, userId)));
    if (!parent) throw new Error("Parent track not found");
  };

  const getTrack = async (userId: string, id: string) => {
    if (!isUuid(id)) return null;
    const [row] = await db
      .select()
      .from(tracks)
      .where(and(eq(tracks.id, id), eq(tracks.userId, userId)));
    return row ? Track.parse(row) : null;
  };

  return {
    async createTrack(userId: string, input: TrackCreate, customMetrics?: Pick<MetricCreate, "label" | "type">[]) {
      const { name, template, color, parentId } = TrackCreate.parse(input);
      if (parentId) await assertOwnParent(userId, parentId);
      const [row] = await db
        .insert(tracks)
        .values({ userId, name, template, color, parentId: parentId ?? null })
        .returning();
      try {
        if (customMetrics) {
          for (const { label, type } of customMetrics) {
            const key = slugOf(label);
            if (!key) throw new DuplicateMetricError();
            const inserted = await db
              .insert(metricDefinitions)
              .values({ userId, trackId: row!.id, key, label, type, unit: null })
              .onConflictDoNothing()
              .returning();
            if (!inserted.length) throw new DuplicateMetricError();
          }
        } else {
          const metrics = TEMPLATE_METRICS[template].map((metric) => ({ ...metric, userId, trackId: row!.id }));
          if (metrics.length) await db.insert(metricDefinitions).values(metrics);
        }
      } catch (error) {
        await db.delete(tracks).where(and(eq(tracks.id, row!.id), eq(tracks.userId, userId)));
        throw error;
      }
      return Track.parse(row);
    },

    async listTracks(userId: string) {
      const rows = await db.select().from(tracks).where(eq(tracks.userId, userId));
      return rows.map((row) => Track.parse(row));
    },

    getTrack,

    async updateTrack(userId: string, id: string, patch: TrackUpdate) {
      const changes = TrackUpdate.parse(patch);
      if (!isUuid(id)) return null;
      if (changes.parentId) await assertOwnParent(userId, changes.parentId);
      const [row] = await db
        .update(tracks)
        .set({ ...changes, updatedAt: new Date() })
        .where(and(eq(tracks.id, id), eq(tracks.userId, userId)))
        .returning();
      return row ? Track.parse(row) : null;
    },

    async listMetrics(userId: string, trackId: string) {
      if (!(await getTrack(userId, trackId))) return null;
      const rows = await db
        .select()
        .from(metricDefinitions)
        .where(and(eq(metricDefinitions.trackId, trackId), eq(metricDefinitions.userId, userId)))
        .orderBy(metricDefinitions.createdAt, metricDefinitions.key);
      return rows.map((row) => MetricDefinition.parse(row));
    },

    async createMetric(userId: string, trackId: string, input: MetricCreate) {
      const { label, type, unit } = MetricCreate.parse(input);
      if (!(await getTrack(userId, trackId))) return null;
      const key = slugOf(label);
      if (!key) throw new DuplicateMetricError();
      const [row] = await db
        .insert(metricDefinitions)
        .values({ userId, trackId, key, label, type, unit: unit || null })
        .onConflictDoNothing()
        .returning();
      if (!row) throw new DuplicateMetricError();
      return MetricDefinition.parse(row);
    },

    async deleteMetric(userId: string, trackId: string, metricId: string) {
      if (!isUuid(trackId) || !isUuid(metricId)) return false;
      const deleted = await db
        .delete(metricDefinitions)
        .where(
          and(
            eq(metricDefinitions.id, metricId),
            eq(metricDefinitions.trackId, trackId),
            eq(metricDefinitions.userId, userId),
          ),
        )
        .returning({ id: metricDefinitions.id });
      return deleted.length > 0;
    },

    async deleteTrack(userId: string, id: string) {
      if (!isUuid(id)) return false;
      const deleted = await db
        .delete(tracks)
        .where(and(eq(tracks.id, id), eq(tracks.userId, userId)))
        .returning({ id: tracks.id })
        .catch((error) => {
          throw pgErrorCode(error) === FOREIGN_KEY_VIOLATION ? new TrackHasTasksError() : error;
        });
      return deleted.length > 0;
    },
  };
};
