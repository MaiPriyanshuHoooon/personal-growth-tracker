import { and, asc, count, desc, eq, gt, gte, inArray, isNotNull, isNull, lt, notInArray, or, sql } from "drizzle-orm";
import { IsoDate, PhaseCreate, PhasePatch, PlanPatch, PlanResponse, SeedRequest, WeekCreate, WeekPatch, type RoadmapOp, type TrackCreate } from "@pgt/contracts";
import type { PgColumn } from "drizzle-orm/pg-core";
import { phases, planWeeks, plans, restDays, tasks } from "../../db/schema.js";
import { createTracksService, type Db } from "../tracks/index.js";
import { buildRoadmapPlan, type TrackKey } from "./domain/roadmap.js";
import { addDays } from "./domain/dates.js";
import { toIcs } from "./domain/ical.js";
import { reschedule } from "./domain/reschedule.js";

const ROADMAP_START = "2026-11-30";
const DEFAULT_CAPACITY_MIN = 120;
const UPDATE_CHUNK = 1000;
const CALENDAR_DAYS = 60;
const BLANK_PLAN_NAME = "My roadmap";
const DAY_MS = 86_400_000;
export class PhaseLimitError extends Error {}

const MAX_PHASES = 52;
const NO_ID = "00000000-0000-0000-0000-000000000000";

const shiftedDate = (column: PgColumn, days: number) => sql`${column} + ${days}::int`;

const ROADMAP_TRACKS: Record<TrackKey, Omit<TrackCreate, "parentId">> = {
  ai: { name: "AI engineering", template: "course", color: "azure" },
  dsa: { name: "DSA", template: "skill", color: "spruce" },
  backend: { name: "Backend", template: "project", color: "ember" },
  design: { name: "System design", template: "skill", color: "violet" },
};
const GUITAR: TrackCreate = { name: "Guitar", template: "skill", color: "crimson" };
const GUITAR_CHILDREN = ["Rhythm", "Lead"];

type BuiltRoadmap = ReturnType<typeof buildRoadmapPlan>;
type RoadmapPlan = Omit<BuiltRoadmap, "phases"> & { phases: Omit<typeof phases.$inferInsert, "userId" | "planId">[] };

const buildBlankRoadmap = (startDate: string, weekCount: number): RoadmapPlan => {
  const endDate = addDays(startDate, weekCount * 7 - 1);
  return {
    name: BLANK_PLAN_NAME,
    startDate,
    endDate,
    dailyCapacityMin: DEFAULT_CAPACITY_MIN,
    phases: [{ number: 1, name: "Phase 1", startDate, endDate, targets: "", checkpoint: "" }],
    weeks: Array.from({ length: weekCount }, (_, i) => ({ weekNo: i + 1, phaseNumber: 1, startDate: addDays(startDate, i * 7), topics: "" })),
    days: [],
    checkpoints: [],
  };
};

export const createPlanningService = (db: Db) => {
  const tracksService = createTracksService(db);

  const findPlan = async (userId: string) => {
    const [plan] = await db.select().from(plans).where(eq(plans.userId, userId)).orderBy(asc(plans.createdAt)).limit(1);
    return plan ?? null;
  };

  const ensureTrack = async (userId: string, input: TrackCreate) => {
    const existing = (await tracksService.listTracks(userId)).find(
      (t) => t.name === input.name && t.parentId === (input.parentId ?? null),
    );
    return existing ?? tracksService.createTrack(userId, input);
  };

  const ensureTracks = async (userId: string) => {
    const ids = {} as Record<TrackKey, string>;
    for (const [key, input] of Object.entries(ROADMAP_TRACKS) as [TrackKey, TrackCreate][]) {
      ids[key] = (await ensureTrack(userId, input)).id;
    }
    const guitar = await ensureTrack(userId, GUITAR);
    for (const name of GUITAR_CHILDREN) await ensureTrack(userId, { ...GUITAR, name, parentId: guitar.id });
    return ids;
  };

  const insertRoadmap = async (userId: string, planId: string, roadmap: RoadmapPlan) => {
    const phaseRows = await db
      .insert(phases)
      .values(roadmap.phases.map((phase) => ({ ...phase, userId, planId })))
      .returning({ id: phases.id, number: phases.number });
    const phaseId = new Map(phaseRows.map((row) => [row.number, row.id]));
    const weekRows = await db
      .insert(planWeeks)
      .values(
        roadmap.weeks.map(({ phaseNumber, ...week }) => ({ ...week, userId, planId, phaseId: phaseId.get(phaseNumber)! })),
      )
      .returning({ id: planWeeks.id, weekNo: planWeeks.weekNo });
    const weekId = new Map(weekRows.map((row) => [row.weekNo, row.id]));
    if (!roadmap.days.length) return;
    const trackIds = await ensureTracks(userId);
    await db.insert(tasks).values(
      roadmap.days.flatMap((day) =>
        day.blocks.map((block, position) => ({
          userId,
          trackId: trackIds[block.track],
          planWeekId: weekId.get(day.weekNo)!,
          plannedDate: day.date,
          minutes: block.minutes,
          title: block.title,
          detail: block.detail,
          position,
        })),
      ),
    );
  };

  const backfillDetails = async (userId: string, startDate: string) => {
    const missing = await db
      .select({ id: tasks.id, title: tasks.title, plannedDate: tasks.plannedDate, originalDate: tasks.originalDate })
      .from(tasks)
      .where(and(eq(tasks.userId, userId), isNull(tasks.detail), isNotNull(tasks.planWeekId)));
    if (!missing.length) return;
    const detailByDayAndTitle = new Map(
      buildRoadmapPlan(startDate).days.flatMap((day) => day.blocks.map((b) => [`${day.date}|${b.title}`, b.detail] as const)),
    );
    const updates = missing.flatMap((t) => {
      const detail = detailByDayAndTitle.get(`${t.originalDate ?? t.plannedDate}|${t.title}`);
      return detail ? [{ id: t.id, detail }] : [];
    });
    for (let i = 0; i < updates.length; i += UPDATE_CHUNK) {
      const values = sql.join(
        updates.slice(i, i + UPDATE_CHUNK).map((t) => sql`(${t.id}::uuid, ${t.detail}::text)`),
        sql`, `,
      );
      await db.execute(sql`
        update ${tasks} set detail = v.detail
        from (values ${values}) as v(id, detail)
        where ${tasks.id} = v.id and ${tasks.userId} = ${userId} and ${tasks.detail} is null`);
    }
  };

  const planWeekIdsOf = (planId: string, userId: string) =>
    db.select({ id: planWeeks.id }).from(planWeeks).where(and(eq(planWeeks.planId, planId), eq(planWeeks.userId, userId)));

  const shiftTasks = (executor: Db, userId: string, weekIds: ReturnType<typeof planWeekIdsOf>, days: number) =>
    executor
      .update(tasks)
      .set({ plannedDate: shiftedDate(tasks.plannedDate, days), originalDate: shiftedDate(tasks.originalDate, days) })
      .where(and(eq(tasks.userId, userId), inArray(tasks.planWeekId, weekIds)));

  const removePlan = (userId: string, planId: string) =>
    db.transaction(async (tx) => {
      await tx.delete(tasks).where(and(eq(tasks.userId, userId), inArray(tasks.planWeekId, planWeekIdsOf(planId, userId))));
      await tx.delete(plans).where(and(eq(plans.id, planId), eq(plans.userId, userId)));
    });

  const syncDates = async (executor: Db, userId: string, planId: string) => {
    const weekRows = await executor
      .select()
      .from(planWeeks)
      .where(and(eq(planWeeks.planId, planId), eq(planWeeks.userId, userId)));
    const startsByPhase = new Map<string, string[]>();
    for (const week of weekRows) startsByPhase.set(week.phaseId, [...(startsByPhase.get(week.phaseId) ?? []), week.startDate]);
    for (const [phaseId, group] of startsByPhase) {
      const starts = group.sort();
      await executor
        .update(phases)
        .set({ startDate: starts[0]!, endDate: addDays(starts.at(-1)!, 6) })
        .where(and(eq(phases.id, phaseId), eq(phases.userId, userId)));
    }
    const lastStart = weekRows.map((week) => week.startDate).sort().at(-1);
    if (lastStart)
      await executor.update(plans).set({ endDate: addDays(lastStart, 6) }).where(and(eq(plans.id, planId), eq(plans.userId, userId)));
    const [plan] = await executor.select({ endDate: plans.endDate }).from(plans).where(and(eq(plans.id, planId), eq(plans.userId, userId)));
    const dayAfterEnd = addDays(plan!.endDate, 1);
    await executor
      .update(phases)
      .set({ startDate: dayAfterEnd, endDate: dayAfterEnd })
      .where(and(eq(phases.planId, planId), eq(phases.userId, userId), notInArray(phases.id, [...startsByPhase.keys(), NO_ID])));
  };

  const removeWeek = async (executor: Db, userId: string, planId: string, week: { id: string; weekNo: number }) => {
    await executor.delete(tasks).where(and(eq(tasks.userId, userId), eq(tasks.planWeekId, week.id)));
    await executor.delete(planWeeks).where(and(eq(planWeeks.id, week.id), eq(planWeeks.userId, userId)));
    const later = and(eq(planWeeks.planId, planId), eq(planWeeks.userId, userId), gt(planWeeks.weekNo, week.weekNo));
    await shiftTasks(executor, userId, db.select({ id: planWeeks.id }).from(planWeeks).where(later), -7);
    await executor
      .update(planWeeks)
      .set({ weekNo: sql`${planWeeks.weekNo} - 1`, startDate: shiftedDate(planWeeks.startDate, -7) })
      .where(later);
    await syncDates(executor, userId, planId);
  };

  const getPlan = async (userId: string) => {
    const plan = await findPlan(userId);
    if (!plan) return null;
    await backfillDetails(userId, plan.startDate);
    const phaseRows = await db
      .select()
      .from(phases)
      .where(and(eq(phases.userId, userId), eq(phases.planId, plan.id)))
      .orderBy(asc(phases.number));
    const weekRows = await db
      .select()
      .from(planWeeks)
      .where(and(eq(planWeeks.userId, userId), eq(planWeeks.planId, plan.id)))
      .orderBy(asc(planWeeks.weekNo));
    const weekIds = weekRows.map((w) => w.id);
    const counts = weekIds.length
      ? await db
          .select({
            weekId: tasks.planWeekId,
            total: count(),
            done: sql<number>`count(*) filter (where ${tasks.status} = 'done')`.mapWith(Number),
          })
          .from(tasks)
          .where(and(eq(tasks.userId, userId), inArray(tasks.planWeekId, weekIds)))
          .groupBy(tasks.planWeekId)
      : [];
    const countOf = new Map(counts.map((c) => [c.weekId, c]));
    const phaseNumber = new Map(phaseRows.map((p) => [p.id, p.number]));
    const weeks = weekRows.map((w) => ({
      id: w.id,
      weekNo: w.weekNo,
      phaseNumber: phaseNumber.get(w.phaseId)!,
      startDate: w.startDate,
      topics: w.topics,
      totalTasks: countOf.get(w.id)?.total ?? 0,
      doneTasks: countOf.get(w.id)?.done ?? 0,
    }));
    return PlanResponse.parse({
      plan,
      phases: phaseRows,
      weeks,
      checkpoints: phaseRows.map((p) => ({ date: p.endDate, title: p.checkpoint })),
      progress: {
        totalTasks: weeks.reduce((sum, w) => sum + w.totalTasks, 0),
        doneTasks: weeks.reduce((sum, w) => sum + w.doneTasks, 0),
      },
    });
  };

  const service = {
    getPlan,

    async listWeekTasks(userId: string) {
      const plan = await findPlan(userId);
      if (!plan) return [];
      const weeks = await db
        .select({ id: planWeeks.id, weekNo: planWeeks.weekNo })
        .from(planWeeks)
        .where(and(eq(planWeeks.userId, userId), eq(planWeeks.planId, plan.id)));
      const weekTasks = await db
        .select({ planWeekId: tasks.planWeekId, minutes: tasks.minutes, status: tasks.status })
        .from(tasks)
        .where(and(eq(tasks.userId, userId), inArray(tasks.planWeekId, weeks.map((week) => week.id))));
      return weeks.map((week) => ({
        weekNo: week.weekNo,
        tasks: weekTasks.filter((task) => task.planWeekId === week.id),
      }));
    },

    async calendarIcs(userId: string, today: string, now: Date) {
      const rows = await db
        .select({ id: tasks.id, title: tasks.title, plannedDate: tasks.plannedDate, startLocal: tasks.startLocal, minutes: tasks.minutes })
        .from(tasks)
        .where(
          and(
            eq(tasks.userId, userId),
            eq(tasks.status, "open"),
            gte(tasks.plannedDate, today),
            lt(tasks.plannedDate, addDays(today, CALENDAR_DAYS)),
          ),
        )
        .orderBy(asc(tasks.plannedDate), asc(tasks.startLocal), asc(tasks.position));
      return toIcs(rows, now);
    },

    async seedRoadmap(userId: string, body?: unknown) {
      const request = SeedRequest.parse(body);
      if (await findPlan(userId)) return { created: false };
      const startDate = request?.startDate ?? ROADMAP_START;
      const roadmap = request?.template === "blank" ? buildBlankRoadmap(startDate, request.weeks ?? 1) : buildRoadmapPlan(startDate);
      const [plan] = await db
        .insert(plans)
        .values({
          userId,
          name: roadmap.name,
          startDate: roadmap.startDate,
          endDate: roadmap.endDate,
          dailyCapacityMin: roadmap.dailyCapacityMin,
        })
        .returning();
      try {
        await insertRoadmap(userId, plan!.id, roadmap);
      } catch (error) {
        await removePlan(userId, plan!.id);
        throw error;
      }
      return { created: true };
    },

    async updatePlan(userId: string, body: unknown) {
      const patch = PlanPatch.parse(body);
      const plan = await findPlan(userId);
      if (!plan) return null;
      const { startDate, ...fields } = patch;
      const delta = startDate ? (Date.parse(startDate) - Date.parse(plan.startDate)) / DAY_MS : 0;
      await db.transaction(async (tx) => {
        await tx
          .update(plans)
          .set({ ...fields, ...(delta && { startDate: addDays(plan.startDate, delta), endDate: addDays(plan.endDate, delta) }) })
          .where(and(eq(plans.id, plan.id), eq(plans.userId, userId)));
        if (!delta) return;
        await tx
          .update(phases)
          .set({ startDate: shiftedDate(phases.startDate, delta), endDate: shiftedDate(phases.endDate, delta) })
          .where(and(eq(phases.planId, plan.id), eq(phases.userId, userId)));
        await tx
          .update(planWeeks)
          .set({ startDate: shiftedDate(planWeeks.startDate, delta) })
          .where(and(eq(planWeeks.planId, plan.id), eq(planWeeks.userId, userId)));
        await shiftTasks(tx, userId, planWeekIdsOf(plan.id, userId), delta);
      });
      return getPlan(userId);
    },

    async updatePhase(userId: string, phaseNumber: number, body: unknown) {
      const patch = PhasePatch.parse(body);
      const plan = await findPlan(userId);
      if (!plan) return null;
      const updated = await db
        .update(phases)
        .set(patch)
        .where(and(eq(phases.planId, plan.id), eq(phases.userId, userId), eq(phases.number, phaseNumber)))
        .returning({ id: phases.id });
      return updated.length ? getPlan(userId) : null;
    },

    async addPhase(userId: string, body: unknown) {
      const { name, targets = "", checkpoint = "" } = PhaseCreate.parse(body);
      const plan = await findPlan(userId);
      if (!plan) return null;
      const [last] = await db
        .select({ number: phases.number })
        .from(phases)
        .where(and(eq(phases.planId, plan.id), eq(phases.userId, userId)))
        .orderBy(desc(phases.number))
        .limit(1);
      if ((last?.number ?? 0) >= MAX_PHASES) throw new PhaseLimitError();
      const startDate = addDays(plan.endDate, 1);
      await db.insert(phases).values({ userId, planId: plan.id, number: (last?.number ?? 0) + 1, name, startDate, endDate: startDate, targets, checkpoint });
      return getPlan(userId);
    },

    async deletePhase(userId: string, phaseNumber: number) {
      const plan = await findPlan(userId);
      if (!plan) return null;
      const found = await db.transaction(async (tx) => {
        const [phase] = await tx
          .select({ id: phases.id })
          .from(phases)
          .where(and(eq(phases.planId, plan.id), eq(phases.userId, userId), eq(phases.number, phaseNumber)));
        if (!phase) return false;
        const doomed = await tx
          .select({ id: planWeeks.id })
          .from(planWeeks)
          .where(and(eq(planWeeks.phaseId, phase.id), eq(planWeeks.userId, userId)));
        const doomedIds = doomed.map((week) => week.id);
        if (doomedIds.length) {
          await tx.delete(tasks).where(and(eq(tasks.userId, userId), inArray(tasks.planWeekId, doomedIds)));
          const [firstDoomed] = await tx
            .select({ weekNo: sql<number>`min(${planWeeks.weekNo})`.mapWith(Number) })
            .from(planWeeks)
            .where(inArray(planWeeks.id, doomedIds));
          await tx.delete(planWeeks).where(and(eq(planWeeks.userId, userId), inArray(planWeeks.id, doomedIds)));
          const later = and(eq(planWeeks.planId, plan.id), eq(planWeeks.userId, userId), gt(planWeeks.weekNo, firstDoomed!.weekNo));
          const shiftDays = doomedIds.length * 7;
          await shiftTasks(tx, userId, db.select({ id: planWeeks.id }).from(planWeeks).where(later), -shiftDays);
          await tx
            .update(planWeeks)
            .set({ weekNo: sql`${planWeeks.weekNo} - ${doomedIds.length}::int`, startDate: shiftedDate(planWeeks.startDate, -shiftDays) })
            .where(later);
        }
        await tx.delete(phases).where(and(eq(phases.id, phase.id), eq(phases.userId, userId)));
        await tx
          .update(phases)
          .set({ number: sql`${phases.number} - 1` })
          .where(and(eq(phases.planId, plan.id), eq(phases.userId, userId), gt(phases.number, phaseNumber)));
        await syncDates(tx, userId, plan.id);
        return true;
      });
      return found ? getPlan(userId) : null;
    },

    async addWeek(userId: string, body: unknown) {
      const { topics, phaseNumber } = WeekCreate.parse(body);
      const plan = await findPlan(userId);
      if (!plan) return null;
      const [last] = await db
        .select()
        .from(planWeeks)
        .where(and(eq(planWeeks.planId, plan.id), eq(planWeeks.userId, userId)))
        .orderBy(desc(planWeeks.weekNo))
        .limit(1);
      const [phase] = await db
        .select()
        .from(phases)
        .where(
          and(
            eq(phases.planId, plan.id),
            eq(phases.userId, userId),
            phaseNumber ? eq(phases.number, phaseNumber) : last ? eq(phases.id, last.phaseId) : undefined,
          ),
        )
        .orderBy(asc(phases.number))
        .limit(1);
      if (!phase) return null;
      await db.transaction(async (tx) => {
        await tx.insert(planWeeks).values({
          userId,
          planId: plan.id,
          phaseId: phase.id,
          weekNo: (last?.weekNo ?? 0) + 1,
          startDate: last ? addDays(last.startDate, 7) : plan.startDate,
          topics,
        });
        await syncDates(tx, userId, plan.id);
      });
      return getPlan(userId);
    },

    async updateWeek(userId: string, weekNo: number, body: unknown) {
      const { topics } = WeekPatch.parse(body);
      const plan = await findPlan(userId);
      if (!plan) return null;
      const updated = await db
        .update(planWeeks)
        .set({ topics })
        .where(and(eq(planWeeks.planId, plan.id), eq(planWeeks.userId, userId), eq(planWeeks.weekNo, weekNo)))
        .returning({ id: planWeeks.id });
      return updated.length ? getPlan(userId) : null;
    },

    async deleteWeek(userId: string, weekNo: number) {
      const plan = await findPlan(userId);
      if (!plan) return null;
      const [week] = await db
        .select({ id: planWeeks.id })
        .from(planWeeks)
        .where(and(eq(planWeeks.planId, plan.id), eq(planWeeks.userId, userId), eq(planWeeks.weekNo, weekNo)));
      if (!week) return null;
      await db.transaction(async (tx) => removeWeek(tx, userId, plan.id, { id: week.id, weekNo }));
      return getPlan(userId);
    },

    async deletePlan(userId: string) {
      const plan = await findPlan(userId);
      if (!plan) return false;
      await removePlan(userId, plan.id);
      return true;
    },

    async rescheduleOverdue(userId: string, today: string) {
      const day = IsoDate.parse(today);
      const capacityMinutes = (await findPlan(userId))?.dailyCapacityMin ?? DEFAULT_CAPACITY_MIN;
      const rest = await db.select({ date: restDays.date }).from(restDays).where(eq(restDays.userId, userId));
      const current = await db
        .select({
          id: tasks.id,
          plannedDate: tasks.plannedDate,
          minutes: tasks.minutes,
          position: tasks.position,
          status: tasks.status,
          originalDate: tasks.originalDate,
        })
        .from(tasks)
        .where(and(eq(tasks.userId, userId), or(eq(tasks.status, "open"), gte(tasks.plannedDate, day))));
      const next = reschedule(current, { today: day, capacityMinutes, restDays: rest.map((r) => r.date) });
      const changed = next.filter((t, i) => t.plannedDate !== current[i]!.plannedDate || t.position !== current[i]!.position);
      for (let i = 0; i < changed.length; i += UPDATE_CHUNK) {
        const values = sql.join(
          changed
            .slice(i, i + UPDATE_CHUNK)
            .map((t) => sql`(${t.id}::uuid, ${t.plannedDate}::date, ${t.position}::int, ${t.originalDate}::date)`),
          sql`, `,
        );
        await db.execute(sql`
          update ${tasks} set planned_date = v.planned_date, position = v.position, original_date = v.original_date, updated_at = now()
          from (values ${values}) as v(id, planned_date, position, original_date)
          where ${tasks.id} = v.id and ${tasks.userId} = ${userId}`);
      }
      return { moved: next.filter((t, i) => t.plannedDate !== current[i]!.plannedDate).length };
    },
  };

  const canApplyRoadmapOps = async (userId: string, ops: RoadmapOp[]) => {
    const plan = await getPlan(userId);
    if (!plan) return false;
    const phaseCount = plan.phases.length + ops.filter((op) => op.op === "add_phase").length;
    const weekCount = plan.weeks.length;
    const phaseOk = (phase: number) => phase <= phaseCount;
    const existingPhaseOk = (phase: number) => phase <= plan.phases.length;
    const weekOk = (week: number) => week <= weekCount;
    return ops.every((op) => {
      if (op.op === "update_phase" || op.op === "delete_phase") return existingPhaseOk(op.phase);
      if (op.op === "add_week") return op.phase === undefined || phaseOk(op.phase);
      if (op.op === "update_week" || op.op === "delete_week") return weekOk(op.week);
      return true;
    });
  };

  const applyRoadmapOps = async (userId: string, ops: RoadmapOp[]) => {
    const weekDeletes = ops.flatMap((op) => (op.op === "delete_week" ? [op.week] : [])).sort((a, b) => b - a);
    const phaseDeletes = ops.flatMap((op) => (op.op === "delete_phase" ? [op.phase] : [])).sort((a, b) => b - a);
    for (const op of ops) {
      if (op.op === "rename_plan") await service.updatePlan(userId, { name: op.name });
      if (op.op === "set_start_date") await service.updatePlan(userId, { startDate: op.startDate });
      if (op.op === "update_phase") await service.updatePhase(userId, op.phase, { name: op.name, targets: op.targets, checkpoint: op.checkpoint });
      if (op.op === "add_phase") await service.addPhase(userId, { name: op.name, targets: op.targets, checkpoint: op.checkpoint });
      if (op.op === "add_week") await service.addWeek(userId, { topics: op.topics, phaseNumber: op.phase });
      if (op.op === "update_week") await service.updateWeek(userId, op.week, { topics: op.topics });
    }
    for (const week of [...new Set(weekDeletes)]) await service.deleteWeek(userId, week);
    for (const phase of [...new Set(phaseDeletes)]) await service.deletePhase(userId, phase);
  };

  return { ...service, canApplyRoadmapOps, applyRoadmapOps };
};

export { addDays, weekdayOf } from "./domain/dates.js";
