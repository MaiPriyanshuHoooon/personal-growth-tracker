import { useEffect, useState } from "react";
import type { AiUsage } from "@pgt/contracts";
import { motion, useReducedMotion } from "motion/react";
import { getAiUsage } from "../lib/api";
import { settle } from "../lib/motion";
import "./ai-usage.css";

const AGENT_LABELS: Record<string, string> = {
  guitar_coach: "Guitar coach",
  planner: "Planner",
  skill_architect: "Skill architect",
  revision_coach: "Revision coach",
  insights_analyst: "Insights analyst",
  career_coach: "Career coach",
  interviewer: "Interviewer",
};

const Meter = ({ label, value, max }: { label: string; value: number; max: number }) => {
  const reduced = useReducedMotion();
  const shown = Math.min(value, max);
  const fraction = max > 0 ? shown / max : 0;
  return (
    <div className="usage-meter" data-over={value > max}>
      <div className="usage-meter-head">
        <span className="t-subhead">{label}</span>
        <span className="t-subhead c-2 num">{`${value} of ${max}`}</span>
      </div>
      <div
        role="meter"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={max}
        aria-valuenow={shown}
        aria-valuetext={`${value} of ${max}`}
        className="usage-meter-bar"
      >
        <motion.div className="usage-meter-fill" initial={{ scaleX: reduced ? fraction : 0 }} animate={{ scaleX: fraction }} transition={reduced ? { duration: 0 } : settle} />
      </div>
    </div>
  );
};

const UsageTable = ({ label, first, rows }: { label: string; first: string; rows: { key: string; name: string; requests: number; tokens: number }[] }) => (
  <div className="usage-table-wrap">
    <table aria-label={label} className="usage-table t-subhead">
      <thead>
        <tr>
          <th scope="col">{first}</th>
          <th scope="col">Requests</th>
          <th scope="col">Tokens</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.key}>
            <td>{row.name}</td>
            <td className="num">{row.requests}</td>
            <td className="num">{row.tokens}</td>
          </tr>
        ))}
      </tbody>
    </table>
  </div>
);

export const AiUsageCard = () => {
  const [usage, setUsage] = useState<AiUsage | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let live = true;
    getAiUsage(30).then(
      (loaded) => {
        if (live) setUsage(loaded);
      },
      () => {
        if (live) setFailed(true);
      },
    );
    return () => {
      live = false;
    };
  }, []);

  if (failed) {
    return (
      <p role="alert" className="field-error t-subhead">
        Couldn't load AI usage. Try again.
      </p>
    );
  }
  if (!usage) return null;

  return (
    <div className="stack-lg">
      <div className="usage-meters">
        <Meter label="Requests today" value={usage.today.requests} max={usage.today.limits.requests} />
        <Meter label="Tokens today" value={usage.today.tokens} max={usage.today.limits.tokens} />
      </div>
      <UsageTable label="Last 30 days" first="Date" rows={usage.byDay.map((day) => ({ key: day.date, name: day.date, requests: day.requests, tokens: day.tokens }))} />
      {usage.byAgent.length === 0 ? (
        <p className="t-subhead c-3">No AI use yet.</p>
      ) : (
        <UsageTable label="By agent" first="Agent" rows={usage.byAgent.map((row) => ({ key: row.agent, name: AGENT_LABELS[row.agent] ?? row.agent, requests: row.requests, tokens: row.tokens }))} />
      )}
    </div>
  );
};
