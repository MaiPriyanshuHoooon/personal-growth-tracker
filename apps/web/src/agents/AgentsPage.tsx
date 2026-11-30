import { useState } from "react";
import { COACH_AGENTS, type CoachAgent } from "@pgt/contracts";
import { CoachCard } from "../guitar/CoachCard";
import "./agents.css";

const AGENT_LABELS: Record<CoachAgent, string> = {
  guitar_coach: "Guitar coach",
  planner: "Planner",
  skill_architect: "Skill architect",
  revision_coach: "Revision coach",
  insights_analyst: "Insights analyst",
  career_coach: "Career coach",
};

export const AgentsPage = () => {
  const [agent, setAgent] = useState<CoachAgent>("guitar_coach");

  return (
    <div className="stack-lg">
      <div role="radiogroup" aria-label="Agent" className="seg agents-picker">
        {COACH_AGENTS.map((candidate) => (
          <label key={candidate} className="seg-opt">
            <input
              type="radio"
              name="agent"
              aria-label={AGENT_LABELS[candidate]}
              className="sr-only"
              checked={agent === candidate}
              onChange={() => setAgent(candidate)}
            />
            <span aria-hidden="true">{AGENT_LABELS[candidate]}</span>
          </label>
        ))}
      </div>
      <CoachCard key={agent} agent={agent} />
    </div>
  );
};
