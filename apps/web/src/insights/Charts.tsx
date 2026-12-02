import type { ReactNode } from "react";
import { Bar, BarChart, CartesianGrid, Legend, Line, LineChart, PolarAngleAxis, PolarGrid, Radar, RadarChart, ResponsiveContainer, XAxis, YAxis } from "recharts";
import type { InsightsCharts, InsightsSummary } from "@pgt/contracts";
import { GlassCard } from "../components/GlassCard";
import { formatDate, hourLabel, percent } from "./format";

const CRITERION_LABELS: Record<string, string> = {
  correctness: "Correctness",
  problem_solving: "Problem solving",
  communication: "Communication",
  depth: "Depth",
  hint_handling: "Hint handling",
};

const AXIS_TICK = { fill: "var(--label-3)", fontSize: 12 };
const CHART_HEIGHT = 240;

const ChartSection = ({ question, empty, headers, rows, children }: { question: string; empty: boolean; headers: string[]; rows: string[][]; children: ReactNode }) => (
  <GlassCard className="span-6 stack-lg chart-section" label={question}>
    <h3 className="t-callout">{question}</h3>
    {empty ? (
      <p className="t-subhead c-2">No data yet</p>
    ) : (
      <>
        <div aria-hidden="true" className="chart-frame">
          <ResponsiveContainer width="100%" height={CHART_HEIGHT}>
            {children as never}
          </ResponsiveContainer>
        </div>
        <details className="chart-data">
          <summary className="t-subhead">Show data</summary>
          <table className="data-table t-subhead">
            <thead>
              <tr>
                {headers.map((header) => (
                  <th key={header} scope="col">
                    {header}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((cells) => (
                <tr key={cells[0]}>
                  {cells.map((cell, index) => (
                    <td key={index}>{cell}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      </>
    )}
  </GlassCard>
);

export const Charts = ({ charts, revision }: { charts: InsightsCharts; revision: InsightsSummary["revision"] }) => {
  const radar = charts.skillRadar.map((point) => ({ ...point, label: CRITERION_LABELS[point.criterion] ?? point.criterion }));
  const windows = charts.timePatterns.buckets.map((bucket) => ({
    window: `${hourLabel(bucket.startHour)}–${hourLabel(bucket.startHour + 2)}`,
    minutes: bucket.minutes,
  }));
  const topics = revision.byTopic.map((row) => ({ ...row, percent: Math.round(row.recall * 100) }));

  return (
    <>
      <ChartSection
        question="Am I doing what I planned each week?"
        empty={charts.planVsActual.length === 0}
        headers={["Week", "Planned min", "Done min"]}
        rows={charts.planVsActual.map((week) => [`Week ${week.weekNo}`, String(week.plannedMin), String(week.doneMin)])}
      >
        <BarChart data={charts.planVsActual.map((week) => ({ ...week, week: `W${week.weekNo}` }))}>
          <CartesianGrid stroke="var(--hairline)" vertical={false} />
          <XAxis dataKey="week" tick={AXIS_TICK} stroke="var(--hairline)" />
          <YAxis tick={AXIS_TICK} stroke="var(--hairline)" />
          <Legend />
          <Bar dataKey="plannedMin" name="Planned" fill="var(--data-soft)" isAnimationActive={false} />
          <Bar dataKey="doneMin" name="Done" fill="var(--tint)" isAnimationActive={false} />
        </BarChart>
      </ChartSection>
      <ChartSection
        question="Are my mock scores improving?"
        empty={charts.mockTrend.length === 0}
        headers={["Date", "Score"]}
        rows={charts.mockTrend.map((point) => [formatDate(point.date), point.score.toFixed(1)])}
      >
        <LineChart data={charts.mockTrend}>
          <CartesianGrid stroke="var(--hairline)" vertical={false} />
          <XAxis dataKey="date" tick={AXIS_TICK} stroke="var(--hairline)" />
          <YAxis domain={[0, 5]} tick={AXIS_TICK} stroke="var(--hairline)" />
          <Line type="monotone" dataKey="score" stroke="var(--tint)" strokeWidth={2} isAnimationActive={false} />
        </LineChart>
      </ChartSection>
      <ChartSection
        question="Where am I strong or weak in mocks?"
        empty={charts.skillRadar.length === 0}
        headers={["Skill", "Score"]}
        rows={radar.map((point) => [point.label, point.score.toFixed(1)])}
      >
        <RadarChart data={radar}>
          <PolarGrid stroke="var(--hairline)" />
          <PolarAngleAxis dataKey="label" tick={AXIS_TICK} />
          <Radar dataKey="score" stroke="var(--tint)" fill="var(--tint)" fillOpacity={0.3} isAnimationActive={false} />
        </RadarChart>
      </ChartSection>
      <ChartSection
        question="When in the day do I get work done?"
        empty={false}
        headers={["Window", "Minutes"]}
        rows={windows.map((bucket) => [bucket.window, String(bucket.minutes)])}
      >
        <BarChart data={windows}>
          <CartesianGrid stroke="var(--hairline)" vertical={false} />
          <XAxis dataKey="window" tick={AXIS_TICK} stroke="var(--hairline)" interval={1} />
          <YAxis tick={AXIS_TICK} stroke="var(--hairline)" />
          <Bar dataKey="minutes" fill="var(--tint)" isAnimationActive={false} />
        </BarChart>
      </ChartSection>
      <ChartSection
        question="Which topics am I remembering?"
        empty={topics.length === 0}
        headers={["Topic", "Recall", "Reviews"]}
        rows={topics.map((row) => [row.topic, percent(row.recall), String(row.reviews)])}
      >
        <BarChart data={topics}>
          <CartesianGrid stroke="var(--hairline)" vertical={false} />
          <XAxis dataKey="topic" tick={AXIS_TICK} stroke="var(--hairline)" />
          <YAxis domain={[0, 100]} tick={AXIS_TICK} stroke="var(--hairline)" />
          <Bar dataKey="percent" fill="var(--tint)" isAnimationActive={false} />
        </BarChart>
      </ChartSection>
    </>
  );
};
