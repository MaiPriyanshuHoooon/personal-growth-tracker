import { and, asc, count, eq, gte, inArray, isNotNull, isNull, lt, or, sql } from "drizzle-orm";
import { IsoDate, PlanResponse, type TrackCreate } from "@pgt/contracts";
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

const ROADMAP_TRACKS: Record<TrackKey, Omit<TrackCreate, "parentId">> = {
  ai: { name: "AI engineering", template: "course", color: "azure" },
  dsa: { name: "DSA", template: "skill", color: "spruce" },
  backend: { name: "Backend", template: "project", color: "ember" },
  design: { name: "System design", template: "skill", color: "violet" },
};
const GUITAR: TrackCreate = { name: "Guitar", template: "skill", color: "crimson" };
const GUITAR_CHILDREN = ["Rhythm", "Lead"];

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

  const insertRoadmap = async (userId: string, planId: string, roadmap: ReturnType<typeof buildRoadmapPlan>) => {
    const trackIds = await ensureTracks(userId);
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

  return {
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

    async seedRoadmap(userId: string) {
      if (await findPlan(userId)) return { created: false };
      const roadmap = buildRoadmapPlan(ROADMAP_START);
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
        const weekIds = db.select({ id: planWeeks.id }).from(planWeeks).where(eq(planWeeks.planId, plan!.id));
        await db.delete(tasks).where(and(eq(tasks.userId, userId), inArray(tasks.planWeekId, weekIds)));
        await db.delete(plans).where(and(eq(plans.id, plan!.id), eq(plans.userId, userId)));
        throw error;
      }
      return { created: true };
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
};

export { addDays, weekdayOf } from "./domain/dates.js";
