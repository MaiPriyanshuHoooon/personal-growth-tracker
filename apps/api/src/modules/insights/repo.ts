import { and, asc, eq } from "drizzle-orm";
import { InsightsCharts, InsightsSummary, IsoDate, RestDay, RestDayCreate, SundayReport } from "@pgt/contracts";
import { restDays } from "../../db/schema.js";
import type { createGuitarService } from "../guitar/index.js";
import type { createInterviewService } from "../interview/index.js";
import { addDays, weekdayOf, type createPlanningService } from "../planning/index.js";
import type { createRevisionService } from "../revision/index.js";
import { istToday, type Clock, type createTasksService } from "../tasks/index.js";
import type { Db } from "../tracks/repo.js";
import { autoInsights } from "./domain/auto-insights.js";
import { constellation } from "./domain/constellation.js";
import { istDateOf } from "./domain/dates.js";
import { forecast } from "./domain/forecast.js";
import { mockTrend, skillRadar } from "./domain/mock-trend.js";
import { planVsActual } from "./domain/plan-vs-actual.js";
import { revisionHealth } from "./domain/revision-health.js";
import { streak } from "./domain/streak.js";
import { sundayReport } from "./domain/sunday-report.js";
import { timePatterns } from "./domain/time-patterns.js";

const SUNDAY = 0;

type InsightsDeps = {
  tasks: ReturnType<typeof createTasksService>;
  planning: ReturnType<typeof createPlanningService>;
  revision: ReturnType<typeof createRevisionService>;
  guitar: ReturnType<typeof createGuitarService>;
  interview: ReturnType<typeof createInterviewService>;
};

type TaskRow = Awaited<ReturnType<InsightsDeps["tasks"]["listTasks"]>>[number];

const SundayWeek = IsoDate.refine((date) => weekdayOf(date) === SUNDAY);

const sumMinutes = (rows: TaskRow[]) => rows.reduce((total, row) => total + row.minutes, 0);

const activityOf = (rows: TaskRow[]) => {
  const byDate = new Map<string, { date: string; doneMin: number; plannedMin: number }>();
  const dayOf = (date: string) => {
    const day = byDate.get(date) ?? { date, doneMin: 0, plannedMin: 0 };
    byDate.set(date, day);
    return day;
  };
  for (const row of rows) {
    dayOf(row.plannedDate).plannedMin += row.minutes;
    if (row.status === "done" && row.completedAt) dayOf(istDateOf(row.completedAt)).doneMin += row.minutes;
  }
  return [...byDate.values()];
};

export const createInsightsRepo = (db: Db, clock: Clock, deps: InsightsDeps) => {
  const listRestDays = async (userId: string) => {
    const rows = await db.select({ date: restDays.date }).from(restDays).where(eq(restDays.userId, userId)).orderBy(asc(restDays.date));
    return rows.map((row) => row.date);
  };

  const load = async (userId: string) => {
    const [taskRows, rest, cards, reviewLogs, sessions, exercises, tempoLogs] = await Promise.all([
      deps.tasks.listTasks(userId),
      listRestDays(userId),
      deps.revision.listCards(userId),
      deps.revision.listReviewLogs(userId),
      deps.interview.listInterviews(userId),
      deps.guitar.listExercises(userId),
      deps.guitar.listTempoLogs(userId),
    ]);
    return { taskRows, rest, cards, reviewLogs, sessions, exercises, tempoLogs };
  };

  type Loaded = Awaited<ReturnType<typeof load>>;

  const summarise = (data: Loaded, today: string) => {
    const activity = activityOf(data.taskRows);
    const forecastResult = forecast({
      remainingMin: sumMinutes(data.taskRows.filter((row) => row.status === "open")),
      history: activity.map(({ date, doneMin }) => ({ date, plannedDoneMin: doneMin })),
      today,
      restDays: data.rest,
    });
    const streakResult = streak({ days: activity.map(({ date, doneMin }) => ({ date, minutes: doneMin })), restDays: data.rest, today });
    const revision = revisionHealth(data.reviewLogs, data.cards, today);
    const patterns = timePatterns(data.taskRows);
    const insights = autoInsights({
      today,
      forecast: forecastResult,
      streak: streakResult,
      revision,
      timePatterns: patterns,
      exercises: data.exercises.map((exercise) => ({
        name: exercise.name,
        logs: data.tempoLogs.filter((log) => log.exerciseId === exercise.id),
      })),
    });
    return { activity, forecast: forecastResult, streak: streakResult, revision, patterns, insights };
  };

  const dayOf = (date: string | undefined) => (date === undefined ? istToday(clock) : IsoDate.parse(date));

  return {
    async getSummary(userId: string, date: string | undefined) {
      const day = dayOf(date);
      const { forecast: forecastResult, streak: streakResult, revision, insights } = summarise(await load(userId), day);
      return InsightsSummary.parse({ forecast: forecastResult, streak: streakResult, revision, insights });
    },

    async getCharts(userId: string, date: string | undefined) {
      const day = dayOf(date);
      const [data, weeks] = await Promise.all([load(userId), deps.planning.listWeekTasks(userId)]);
      return InsightsCharts.parse({
        planVsActual: planVsActual(weeks),
        mockTrend: mockTrend(data.sessions),
        skillRadar: skillRadar(data.sessions),
        timePatterns: summarise(data, day).patterns,
        constellation: constellation(data.cards, data.reviewLogs),
      });
    },

    async getReport(userId: string, week: string | undefined) {
      const today = istToday(clock);
      const sunday = SundayWeek.parse(week ?? addDays(today, -weekdayOf(today)));
      const data = await load(userId);
      const { activity, insights } = summarise(data, today);
      return SundayReport.parse(
        sundayReport(
          { activity, restDays: data.rest, reviewLogs: data.reviewLogs, mocks: data.sessions, tempoLogs: data.tempoLogs, insights },
          sunday,
        ),
      );
    },

    async listRestDays(userId: string) {
      return (await listRestDays(userId)).map((date) => RestDay.parse({ date }));
    },

    async addRestDay(userId: string, input: unknown) {
      const { date } = RestDayCreate.parse(input);
      const inserted = await db.insert(restDays).values({ userId, date }).onConflictDoNothing().returning({ date: restDays.date });
      return { rest: RestDay.parse({ date }), created: inserted.length > 0 };
    },

    async removeRestDay(userId: string, date: string) {
      if (!IsoDate.safeParse(date).success) return false;
      const deleted = await db
        .delete(restDays)
        .where(and(eq(restDays.userId, userId), eq(restDays.date, date)))
        .returning({ id: restDays.id });
      return deleted.length > 0;
    },
  };
};
