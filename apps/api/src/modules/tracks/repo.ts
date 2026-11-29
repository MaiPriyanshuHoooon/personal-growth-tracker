import { and, eq } from "drizzle-orm";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { z } from "zod";
import { Track, TrackCreate, TrackUpdate } from "@pgt/contracts";
import type * as schema from "../../db/schema.js";
import { metricDefinitions, tracks } from "../../db/schema.js";

export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;

const TEMPLATE_METRICS: Record<TrackCreate["template"], { key: string; type: string; unit: string | null }[]> = {
  course: [
    { key: "time", type: "duration", unit: "minutes" },
    { key: "lessons", type: "count", unit: "lessons" },
  ],
  skill: [
    { key: "time", type: "duration", unit: "minutes" },
    { key: "rating", type: "rating", unit: null },
  ],
  habit: [{ key: "done", type: "boolean", unit: null }],
  reading: [{ key: "pages", type: "count", unit: "pages" }],
  project: [{ key: "time", type: "duration", unit: "minutes" }],
  blank: [],
};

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
    async createTrack(userId: string, input: TrackCreate) {
      const { name, template, color, parentId } = TrackCreate.parse(input);
      if (parentId) await assertOwnParent(userId, parentId);
      const [row] = await db
        .insert(tracks)
        .values({ userId, name, template, color, parentId: parentId ?? null })
        .returning();
      const metrics = TEMPLATE_METRICS[template].map((metric) => ({ ...metric, userId, trackId: row!.id }));
      if (metrics.length) {
        try {
          await db.insert(metricDefinitions).values(metrics);
        } catch (error) {
          await db.delete(tracks).where(and(eq(tracks.id, row!.id), eq(tracks.userId, userId)));
          throw error;
        }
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

    async deleteTrack(userId: string, id: string) {
      if (!isUuid(id)) return false;
      const deleted = await db
        .delete(tracks)
        .where(and(eq(tracks.id, id), eq(tracks.userId, userId)))
        .returning({ id: tracks.id });
      return deleted.length > 0;
    },
  };
};
