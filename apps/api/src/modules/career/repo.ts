import { and, asc, eq, ne } from "drizzle-orm";
import { z } from "zod";
import { APPLICATION_STAGES, Application, ApplicationCreate, ApplicationUpdate } from "@pgt/contracts";
import { applications } from "../../db/schema.js";
import type { Clock } from "../tasks/index.js";
import type { Db } from "../tracks/repo.js";

const isUuid = (id: string) => z.uuid().safeParse(id).success;

const stageOrder = (stage: Application["stage"]) => APPLICATION_STAGES.indexOf(stage);

export const createCareerRepo = (db: Db, clock: Clock) => {
  const find = async (userId: string, id: string) => {
    if (!isUuid(id)) return null;
    const [row] = await db
      .select()
      .from(applications)
      .where(and(eq(applications.id, id), eq(applications.userId, userId)));
    return row ?? null;
  };

  const idsInStage = async (userId: string, stage: Application["stage"], excludeId: string | null) => {
    const rows = await db
      .select({ id: applications.id })
      .from(applications)
      .where(and(eq(applications.userId, userId), eq(applications.stage, stage), ...(excludeId ? [ne(applications.id, excludeId)] : [])))
      .orderBy(asc(applications.position), asc(applications.createdAt));
    return rows.map((row) => row.id);
  };

  const writePositions = async (userId: string, ids: string[]) => {
    for (const [position, id] of ids.entries()) {
      await db
        .update(applications)
        .set({ position })
        .where(and(eq(applications.id, id), eq(applications.userId, userId)));
    }
  };

  return {
    async listApplications(userId: string) {
      const rows = await db.select().from(applications).where(eq(applications.userId, userId));
      return rows
        .sort((a, b) => stageOrder(a.stage) - stageOrder(b.stage) || a.position - b.position)
        .map((row) => Application.parse(row));
    },

    async createApplication(userId: string, input: unknown) {
      const parsed = ApplicationCreate.parse(input);
      const position = (await idsInStage(userId, parsed.stage, null)).length;
      const now = clock.now();
      const [row] = await db
        .insert(applications)
        .values({ ...parsed, appliedOn: parsed.appliedOn ?? null, userId, position, createdAt: now, updatedAt: now })
        .returning();
      return Application.parse(row);
    },

    async updateApplication(userId: string, id: string, input: unknown) {
      const { position, ...fields } = ApplicationUpdate.parse(input);
      const current = await find(userId, id);
      if (!current) return null;
      const stage = fields.stage ?? current.stage;
      const moves = stage !== current.stage || position !== undefined;
      const siblings = moves ? await idsInStage(userId, stage, id) : [];
      const target = position === undefined ? siblings.length : Math.min(position, siblings.length);
      const [row] = await db
        .update(applications)
        .set({ ...fields, ...(moves ? { position: target } : {}), updatedAt: clock.now() })
        .where(and(eq(applications.id, id), eq(applications.userId, userId)))
        .returning();
      if (moves) {
        await writePositions(userId, siblings.toSpliced(target, 0, id));
        if (stage !== current.stage) await writePositions(userId, await idsInStage(userId, current.stage, null));
      }
      return Application.parse({ ...row, position: moves ? target : row!.position });
    },

    async deleteApplication(userId: string, id: string) {
      if (!isUuid(id)) return false;
      const rows = await db
        .delete(applications)
        .where(and(eq(applications.id, id), eq(applications.userId, userId)))
        .returning({ id: applications.id, stage: applications.stage });
      const [deleted] = rows;
      if (!deleted) return false;
      await writePositions(userId, await idsInStage(userId, deleted.stage, null));
      return true;
    },
  };
};
