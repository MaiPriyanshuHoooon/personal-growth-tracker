import { eq } from "drizzle-orm";
import type { PgColumn, PgTable } from "drizzle-orm/pg-core";
import { AccountDelete, type ExportResponse } from "@pgt/contracts";
import * as s from "../../db/schema.js";
import type { Clock } from "../tasks/index.js";
import type { Db } from "../tracks/repo.js";

type UserTable = PgTable & { userId: PgColumn };

export class ConfirmationMismatchError extends Error {}

export const createAccountService = (db: Db, clock: Clock) => {
  const exportData = async (userId: string): Promise<ExportResponse | null> => {
    const [user] = await db.select({ email: s.users.email, name: s.users.name, createdAt: s.users.createdAt }).from(s.users).where(eq(s.users.id, userId));
    if (!user) return null;
    const rowsOf = (table: UserTable) => db.select().from(table).where(eq(table.userId, userId)) as Promise<Record<string, unknown>[]>;
    const [
      tracks, metrics, tasks, restDays, plans, phases, weeks, cards, reviewLogs, gaps, interviews,
      interviewMessages, proposals, agentRuns, coachMessages, applications, conversations, chatMessages,
      exercises, tempoLogs, repertoire, sessions,
    ] = await Promise.all([
      rowsOf(s.tracks), rowsOf(s.metricDefinitions), rowsOf(s.tasks), rowsOf(s.restDays), rowsOf(s.plans), rowsOf(s.phases),
      rowsOf(s.planWeeks), rowsOf(s.cards), rowsOf(s.reviewLogs), rowsOf(s.gapItems), rowsOf(s.mockSessions),
      rowsOf(s.mockMessages), rowsOf(s.proposals), rowsOf(s.agentRuns), rowsOf(s.coachMessages), rowsOf(s.applications),
      rowsOf(s.conversations), rowsOf(s.chatMessages), rowsOf(s.guitarExercises), rowsOf(s.tempoLogs),
      rowsOf(s.repertoireItems), rowsOf(s.practiceSessions),
    ]);
    return {
      exportedAt: clock.now(),
      user,
      tracks, metrics, tasks, restDays, plans, phases, weeks, cards, reviewLogs, gaps, interviews,
      interviewMessages, proposals, agentRuns, coachMessages, applications, conversations, chatMessages,
      guitar: { exercises, tempoLogs, repertoire, sessions },
    };
  };

  const deleteAccount = async (userId: string, input: unknown) => {
    const { confirm } = AccountDelete.parse(input);
    return db.transaction(async (tx) => {
      const [user] = await tx.select({ email: s.users.email }).from(s.users).where(eq(s.users.id, userId));
      if (!user || user.email !== confirm) throw new ConfirmationMismatchError();
      await tx.delete(s.users).where(eq(s.users.id, userId));
    });
  };

  return { exportData, deleteAccount };
};
