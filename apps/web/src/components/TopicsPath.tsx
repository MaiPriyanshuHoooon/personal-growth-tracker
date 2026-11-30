import { useCallback, useEffect, useState } from "react";
import { resourcesForPhase, type PlanResponse } from "@pgt/contracts";
import { Check } from "lucide-react";
import { Button } from "./Button";
import { GlassCard } from "./GlassCard";
import { ResourceName, topicChips } from "./planParts";
import { ApiError, getPlan, seedPlan } from "../lib/api";
import { diffDays } from "../lib/dates";

type Week = PlanResponse["weeks"][number];

const Node = ({ week, today }: { week: Week; today: string }) => {
  const elapsed = diffDays(today, week.startDate);
  const current = elapsed >= 0 && elapsed < 7;
  const done = elapsed >= 7;
  return (
    <li aria-label={`Week ${week.weekNo}`} aria-current={current ? "step" : undefined} data-done={done ? "true" : undefined} className="path-node">
      <span aria-hidden="true" className="path-dot">
        {done && <Check strokeWidth={3} />}
      </span>
      <div className="path-body">
        <span className="t-footnote c-3">Week {week.weekNo}</span>
        <ul className="chips" aria-label={`Week ${week.weekNo} topics`}>
          {topicChips(week.topics).map((topic) => (
            <li key={topic} className="chip">
              {topic}
            </li>
          ))}
        </ul>
        <ul className="t-footnote c-2 week-resources" aria-label={`Week ${week.weekNo} resources`}>
          {resourcesForPhase(week.phaseNumber).map((resource) => (
            <li key={resource.name} className="chip">
              <ResourceName resource={resource} />
            </li>
          ))}
        </ul>
      </div>
    </li>
  );
};

export const TopicsPath = ({ today }: { today: string }) => {
  const [plan, setPlan] = useState<PlanResponse | null>(null);
  const [missing, setMissing] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let live = true;
    getPlan().then(
      (next) => live && setPlan(next),
      (failure: unknown) => live && (failure instanceof ApiError && failure.status === 404 ? setMissing(true) : setError("Couldn't load your plan. Try again in a moment.")),
    );
    return () => {
      live = false;
    };
  }, []);

  const seed = useCallback(() => {
    setError("");
    seedPlan().then(setPlan, () => setError("Couldn't load the roadmap. Try again in a moment."));
  }, []);

  const alert = error && (
    <p role="alert" className="field-error t-subhead">
      {error}
    </p>
  );

  if (!plan) {
    return missing ? (
      <>
        {alert}
        <GlassCard className="stack-lg" label="Topics">
          <h2 className="t-headline">Topics</h2>
          <p className="t-subhead c-2">Start from the 34-week plan and adjust it as you go.</p>
          <Button onClick={seed}>Load my 34-week roadmap</Button>
        </GlassCard>
      </>
    ) : (
      alert || null
    );
  }

  return (
    <>
      {alert}
      <GlassCard className="stack-lg" label="Topics">
        <h2 className="t-headline">Topics</h2>
        <ol aria-label="Topics path" className="path">
          {plan.phases.flatMap((phase) => [
            <li key={`phase-${phase.number}`} className="path-phase t-footnote c-2">
              Phase {phase.number}: {phase.name}
            </li>,
            ...plan.weeks.filter((week) => week.phaseNumber === phase.number).map((week) => <Node key={week.weekNo} week={week} today={today} />),
          ])}
        </ol>
      </GlassCard>
    </>
  );
};
