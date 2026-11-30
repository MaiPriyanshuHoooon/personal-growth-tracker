import { and, asc, desc, eq, gte, lte } from "drizzle-orm";
import { z } from "zod";
import { Card, CardCreate, CardReview, CardUpdate, DueResponse, GapCreate, GapItem, GapToCard, IsoDate } from "@pgt/contracts";
import { cards, gapItems, reviewLogs } from "../../db/schema.js";
import { addDays } from "../planning/index.js";
import { istToday, type Clock } from "../tasks/index.js";
import type { Db } from "../tracks/repo.js";
import { fixedIntervalScheduler, pickCumulative, resolveFromBlank, scheduleNew } from "./domain/scheduler.js";

const UPCOMING_DAYS = 7;

const isUuid = (id: string) => z.uuid().safeParse(id).success;

const toCard = (row: typeof cards.$inferSelect) => Card.parse({ ...row, resolveFromBlank: resolveFromBlank(row.step, row.pool) });

export const createRevisionRepo = (db: Db, clock: Clock) => {
  const findCard = async (userId: string, id: string) => {
    if (!isUuid(id)) return null;
    const [row] = await db
      .select()
      .from(cards)
      .where(and(eq(cards.id, id), eq(cards.userId, userId)));
    return row ?? null;
  };

  const findGap = async (userId: string, id: string) => {
    if (!isUuid(id)) return null;
    const [row] = await db
      .select()
      .from(gapItems)
      .where(and(eq(gapItems.id, id), eq(gapItems.userId, userId)));
    return row ?? null;
  };

  const insertCard = async (userId: string, input: CardCreate) => {
    const [row] = await db
      .insert(cards)
      .values({ ...input, userId, ...scheduleNew(istToday(clock)) })
      .returning();
    return toCard(row!);
  };

  return {
    async getDue(userId: string, date: string | undefined) {
      const day = date === undefined ? istToday(clock) : IsoDate.parse(date);
      const dueRows = (pool: "active" | "monthly") =>
        db
          .select()
          .from(cards)
          .where(and(eq(cards.userId, userId), eq(cards.pool, pool), lte(cards.dueOn, day)))
          .orderBy(asc(cards.dueOn), asc(cards.id));
      const [due, monthly, upcomingRows] = await Promise.all([
        dueRows("active"),
        dueRows("monthly"),
        db
          .select({ dueOn: cards.dueOn })
          .from(cards)
          .where(
            and(eq(cards.userId, userId), eq(cards.pool, "active"), gte(cards.dueOn, addDays(day, 1)), lte(cards.dueOn, addDays(day, UPCOMING_DAYS))),
          ),
      ]);
      return DueResponse.parse({
        date: day,
        due: due.map(toCard),
        cumulative: pickCumulative(monthly, `${userId}|${day}`).map(toCard),
        upcoming: Array.from({ length: UPCOMING_DAYS }, (_, i) => {
          const upcomingDate = addDays(day, i + 1);
          return { date: upcomingDate, count: upcomingRows.filter((row) => row.dueOn === upcomingDate).length };
        }),
      });
    },

    async listCards(userId: string) {
      const rows = await db.select().from(cards).where(eq(cards.userId, userId)).orderBy(asc(cards.dueOn), asc(cards.createdAt), asc(cards.id));
      return rows.map(toCard);
    },

    async listReviewLogs(userId: string) {
      return db
        .select({ cardId: reviewLogs.cardId, grade: reviewLogs.grade, reviewedOn: reviewLogs.reviewedOn })
        .from(reviewLogs)
        .where(eq(reviewLogs.userId, userId));
    },

    async createCards(userId: string, inputs: Omit<CardCreate, "source">[], source: CardCreate["source"]) {
      const parsed = CardCreate.array().parse(inputs.map((input) => ({ ...input, source })));
      const rows = [];
      for (const input of parsed) {
        const [row] = await db
          .insert(cards)
          .values({ ...input, userId, ...scheduleNew(istToday(clock)) })
          .returning();
        rows.push(row!);
      }
      return rows.map(toCard);
    },

    createCard: (userId: string, input: unknown) => insertCard(userId, CardCreate.parse(input)),

    async updateCard(userId: string, id: string, input: unknown) {
      const patch = CardUpdate.parse(input);
      if (!(await findCard(userId, id))) return null;
      const [row] = await db
        .update(cards)
        .set({ ...patch, updatedAt: clock.now() })
        .where(and(eq(cards.id, id), eq(cards.userId, userId)))
        .returning();
      return toCard(row!);
    },

    async deleteCard(userId: string, id: string) {
      if (!isUuid(id)) return false;
      const deleted = await db
        .delete(cards)
        .where(and(eq(cards.id, id), eq(cards.userId, userId)))
        .returning({ id: cards.id });
      return deleted.length > 0;
    },

    async reviewCard(userId: string, id: string, input: unknown) {
      const { grade } = CardReview.parse(input);
      const current = await findCard(userId, id);
      if (!current) return null;
      const reviewedOn = istToday(clock);
      const next = fixedIntervalScheduler.next(current, grade, reviewedOn);
      return db.transaction(async (tx) => {
        const [row] = await tx
          .update(cards)
          .set({ ...next, updatedAt: clock.now() })
          .where(and(eq(cards.id, id), eq(cards.userId, userId)))
          .returning();
        await tx.insert(reviewLogs).values({ userId, cardId: id, grade, reviewedOn, reviewedAt: clock.now() });
        return toCard(row!);
      });
    },

    async listGaps(userId: string) {
      const rows = await db
        .select()
        .from(gapItems)
        .where(eq(gapItems.userId, userId))
        .orderBy(asc(gapItems.status), desc(gapItems.createdAt));
      return rows.map((row) => GapItem.parse(row));
    },

    async createGap(userId: string, input: unknown) {
      const [row] = await db
        .insert(gapItems)
        .values({ ...GapCreate.parse(input), userId })
        .returning();
      return GapItem.parse(row);
    },

    async gapToCard(userId: string, id: string, input: unknown) {
      const { front, back } = GapToCard.parse(input);
      const gap = await findGap(userId, id);
      if (!gap) return null;
      const card = await insertCard(userId, { topic: gap.topic, front, back, source: "gap" });
      await db
        .update(gapItems)
        .set({ status: "carded", cardId: card.id })
        .where(and(eq(gapItems.id, id), eq(gapItems.userId, userId)));
      return card;
    },

    async deleteGap(userId: string, id: string) {
      if (!isUuid(id)) return false;
      const deleted = await db
        .delete(gapItems)
        .where(and(eq(gapItems.id, id), eq(gapItems.userId, userId)))
        .returning({ id: gapItems.id });
      return deleted.length > 0;
    },
  };
};
