import { lazy, Suspense, useEffect, useState } from "react";
import { Snowflake } from "lucide-react";
import type { AutoInsight, InsightsCharts, InsightsSummary, SundayReport } from "@pgt/contracts";
import { Button } from "../components/Button";
import { GlassCard } from "../components/GlassCard";
import { SkeletonCard } from "../components/SkeletonCard";
import { Heatmap } from "../components/Heatmap";
import { getInsightsCharts, getInsightsSummary, getSundayReport } from "../lib/api";
import { addDays, mondayIndex } from "../lib/dates";
import { Constellation } from "./Constellation";
import { ForecastChart, StreakGraphics } from "./Graphics";
import { formatDate, formatDayMonth, hourLabel, percent, plural } from "./format";

const Charts = lazy(() => import("./Charts").then((module) => ({ default: module.Charts })));

const SUMMARY_FAILED = "Couldn't load your insights. Try again in a moment.";
const CHARTS_FAILED = "Couldn't load your charts. Try again in a moment.";
const REPORT_FAILED = "Couldn't load that report. Try again in a moment.";

const insightText = (insight: AutoInsight, goal: string) => {
  const data = insight.data as Record<string, unknown>;
  switch (insight.type) {
    case "behind_goal":
      return `You are ${plural(Number(data.daysBehind), "day")} behind the ${formatDate(goal)} goal.`;
    case "streak_at_risk":
      return `Your ${Number(data.current)}-day streak ends tonight unless you log 30 minutes.`;
    case "low_recall_topic":
      return `Recall on ${String(data.topic)} is ${percent(Number(data.recall))}. Review it this week.`;
    case "best_window":
      return `You get the most done between ${hourLabel(Number(data.startHour))} and ${hourLabel(Number(data.endHour))}.`;
    case "bpm_flat":
      return `${String(data.exercise)} has not got faster in 14 days.`;
    case "cards_overdue": {
      const overdue = Number(data.overdue);
      return overdue === 1 ? "1 revision card is overdue." : `${overdue} revision cards are overdue.`;
    }
  }
};

const ForecastCard = ({ forecast, weeks }: { forecast: InsightsSummary["forecast"]; weeks: InsightsCharts["planVsActual"] | null }) => {
  const { finish, early, late, goal, daysAhead } = forecast;
  const verdict =
    daysAhead === null
      ? "Not enough data yet"
      : daysAhead === 0
        ? "On the goal date"
        : `${plural(Math.abs(daysAhead), "day")} ${daysAhead > 0 ? "ahead" : "behind"}`;

  return (
    <GlassCard className="stack-lg forecast-hero" label="Forecast">
      <h2 className="t-headline">Forecast</h2>
      {finish && <p className="t-title2 num">{formatDate(finish)}</p>}
      <p className={`t-callout${daysAhead !== null && daysAhead < 0 ? " forecast-behind" : ""}`}>{verdict}</p>
      {early && late && early !== late && (
        <p className="t-subhead c-2 num">
          {formatDate(early)} – {formatDate(late)}
        </p>
      )}
      <p className="t-subhead c-3 num">{formatDate(goal)}</p>
      {weeks && <ForecastChart weeks={weeks} />}
    </GlassCard>
  );
};

const StreakCard = ({ streak, today }: { streak: InsightsSummary["streak"]; today: string }) => (
  <GlassCard className="stack-lg" label="Streak">
    <h2 className="t-headline">Streak</h2>
    <p className="t-title2 num">{plural(streak.current, "day")}</p>
    <p className="t-subhead c-2 num">Longest {plural(streak.longest, "day")}</p>
    <StreakGraphics streak={streak} today={today} />
    <span role="img" aria-label={plural(streak.freezes, "freeze")} className="freezes">
      {Array.from({ length: streak.freezes }, (_, index) => (
        <Snowflake key={index} aria-hidden="true" className="freeze-icon" />
      ))}
    </span>
    {streak.atRisk && streak.current > 0 && <p className="t-subhead streak-risk">Log 30 minutes today to keep it going</p>}
  </GlassCard>
);

const InsightList = ({ insights, goal }: { insights: AutoInsight[]; goal: string }) => (
  <GlassCard className="stack-lg" label="What needs attention">
    <h2 className="t-headline">What needs attention</h2>
    {insights.length === 0 ? (
      <p className="t-subhead c-2">Nothing needs attention right now.</p>
    ) : (
      <ul aria-label="Auto insights" className="rows">
        {insights.map((insight, index) => (
          <li key={`${insight.type}-${index}`} data-severity={insight.severity} className="insight t-callout">
            {insightText(insight, goal)}
          </li>
        ))}
      </ul>
    )}
  </GlassCard>
);

const ReportCard = ({ report }: { report: SundayReport }) => (
  <GlassCard className="stack-lg" label="Sunday report">
    <h2 className="t-headline">Sunday report</h2>
    <p className="t-callout num">
      {formatDayMonth(report.week.start)} – {formatDayMonth(report.week.end)}
    </p>
    <ul className="report-facts t-subhead num">
      <li>
        {report.doneMin} of {report.plannedMin} min
      </li>
      <li>Streak {plural(report.streak, "day")}</li>
      <li>{plural(report.cardsReviewed, "card")} reviewed</li>
      <li>Recall {report.recall === null ? "—" : percent(report.recall)}</li>
      <li>{plural(report.mocks, "mock")}</li>
      <li>Best {report.bestBpm === null ? "—" : report.bestBpm} bpm</li>
    </ul>
  </GlassCard>
);

const ChartSkeletons = () => (
  <>
    {Array.from({ length: 5 }, (_, index) => (
      <SkeletonCard key={index} className="span-6 skeleton-chart" />
    ))}
  </>
);

const useSundayReport = (today: string) => {
  const isSunday = mondayIndex(today) === 6;
  const [week, setWeek] = useState<string | null>(isSunday ? today : null);
  const [report, setReport] = useState<SundayReport | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (week === null) return;
    let live = true;
    setReport(null);
    setError("");
    getSundayReport(week).then(
      (next) => live && setReport(next),
      () => live && setError(REPORT_FAILED),
    );
    return () => {
      live = false;
    };
  }, [week]);

  const lastWeek = () => setWeek(addDays(today, -(mondayIndex(today) + 1)));
  return { report, error, lastWeek };
};

export type ProgressSection = "overview" | "activity" | "charts";

const useInsightsData = (today: string, enabled: boolean) => {
  const [summary, setSummary] = useState<InsightsSummary | null>(null);
  const [charts, setCharts] = useState<InsightsCharts | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!enabled) return;
    let live = true;
    getInsightsSummary(today).then(
      (next) => live && setSummary(next),
      () => live && setError(SUMMARY_FAILED),
    );
    getInsightsCharts(today).then(
      (next) => live && setCharts(next),
      () => live && setError(CHARTS_FAILED),
    );
    return () => {
      live = false;
    };
  }, [today, enabled]);

  return { summary, charts, error };
};

const Alert = ({ message }: { message: string }) =>
  message ? (
    <p role="alert" className="field-error t-subhead">
      {message}
    </p>
  ) : null;

const ActivitySection = ({ today }: { today: string }) => {
  const sunday = useSundayReport(today);
  return (
    <>
      <Alert message={sunday.error} />
      {sunday.report && <ReportCard report={sunday.report} />}
      <div className="report-actions">
        <Button className="btn-quiet" onClick={sunday.lastWeek}>
          Last week
        </Button>
      </div>
      <Heatmap today={today} />
    </>
  );
};

export const InsightsPage = ({ today, section }: { today: string; section: ProgressSection }) => {
  const { summary, charts, error } = useInsightsData(today, section !== "activity");

  if (section === "activity") return <ActivitySection today={today} />;

  if (section === "overview") {
    return (
      <>
        <Alert message={error} />
        {summary ? (
          <>
            <ForecastCard forecast={summary.forecast} weeks={charts?.planVsActual ?? null} />
            <StreakCard streak={summary.streak} today={today} />
            <InsightList insights={summary.insights} goal={summary.forecast.goal} />
          </>
        ) : (
          !error && (
            <>
              <SkeletonCard className="skeleton-forecast" />
              <SkeletonCard className="skeleton-streak" />
              <SkeletonCard className="skeleton-insights" />
            </>
          )
        )}
      </>
    );
  }

  return (
    <>
      <Alert message={error} />
      {charts ? (
        <GlassCard className="stack-lg" label="Topics">
          <h2 className="t-headline">Topics</h2>
          <Constellation stars={charts.constellation} />
        </GlassCard>
      ) : (
        !error && <SkeletonCard className="skeleton-topics" />
      )}
      {charts && summary ? (
        <Suspense fallback={<ChartSkeletons />}>
          <Charts charts={charts} revision={summary.revision} />
        </Suspense>
      ) : (
        !error && <ChartSkeletons />
      )}
    </>
  );
};
