import { useCallback, useEffect, useState } from "react";
import { SkeletonCard } from "./SkeletonCard";
import { resourcesForPhase, type PlanResponse } from "@pgt/contracts";
import { Check } from "lucide-react";
import { Button } from "./Button";
import { GlassCard } from "./GlassCard";
import { ResourceName, topicChips } from "./planParts";
import { ApiError, TOPICS_DONE_KEY, getPlan, seedPlan } from "../lib/api";
import { diffDays } from "../lib/dates";
import "./topics.css";


const readDone = (): Set<string> => {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(TOPICS_DONE_KEY) ?? "[]");
    return new Set(Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === "string") : []);
  } catch {
    return new Set();
  }
};

const writeDone = (done: Set<string>) => {
  try {
    localStorage.setItem(TOPICS_DONE_KEY, JSON.stringify([...done]));
  } catch {
    return;
  }
};

type Week = PlanResponse["weeks"][number];

const Node = ({ week, today, done: covered, onToggle }: { week: Week; today: string; done: Set<string>; onToggle: (key: string) => void }) => {
  const topics = topicChips(week.topics);
  const coveredCount = topics.filter((topic) => covered.has(`${week.weekNo}:${topic}`)).length;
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
        <span className="t-footnote c-3 num">
          {coveredCount} / {topics.length} covered
        </span>
        <ul className="topic-list" aria-label={`Week ${week.weekNo} topics`}>
          {topics.map((topic) => {
            const key = `${week.weekNo}:${topic}`;
            return (
              <li key={topic} className="topic-item">
                <label className="topic-label t-subhead">
                  <input type="checkbox" className="topic-check" checked={covered.has(key)} onChange={() => onToggle(key)} />
                  <span aria-hidden="true" className="topic-bullet" />
                  <span className="topic-text">{topic}</span>
                </label>
              </li>
            );
          })}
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
  const [covered, setCovered] = useState(readDone);

  const toggle = useCallback((key: string) => {
    setCovered((current) => {
      const next = new Set(current);
      if (!next.delete(key)) next.add(key);
      writeDone(next);
      return next;
    });
  }, []);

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
      alert || <SkeletonCard className="skeleton-topics" lines={6} />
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
            ...plan.weeks.filter((week) => week.phaseNumber === phase.number).map((week) => <Node key={week.weekNo} week={week} today={today} done={covered} onToggle={toggle} />),
          ])}
        </ol>
      </GlassCard>
    </>
  );
};
