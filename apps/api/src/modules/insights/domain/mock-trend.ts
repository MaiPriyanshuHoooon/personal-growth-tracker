import { istDateOf } from "./dates.js";

export const CRITERIA = ["correctness", "problem_solving", "communication", "depth", "hint_handling"] as const;
type Criterion = (typeof CRITERIA)[number];

type Session = {
  status: "active" | "completed";
  completedAt: Date | null;
  scorecard: { criteria: Record<Criterion, { score: number }> } | null;
};
type ScoredSession = { completedAt: Date; scorecard: NonNullable<Session["scorecard"]> };

const RADAR_SESSIONS = 5;

const scoredSessions = (sessions: Session[]) =>
  sessions
    .filter((session): session is Session & ScoredSession => session.status === "completed" && session.completedAt !== null && session.scorecard !== null)
    .sort((a, b) => a.completedAt.getTime() - b.completedAt.getTime());

export const mockTrend = (sessions: Session[]) =>
  scoredSessions(sessions).map((session) => ({
    date: istDateOf(session.completedAt),
    score: CRITERIA.reduce((total, criterion) => total + session.scorecard.criteria[criterion].score, 0) / CRITERIA.length,
  }));

export const skillRadar = (sessions: Session[]) => {
  const recent = scoredSessions(sessions).slice(-RADAR_SESSIONS);
  if (recent.length === 0) return [];
  return CRITERIA.map((criterion) => ({
    criterion,
    score: recent.reduce((total, session) => total + session.scorecard.criteria[criterion].score, 0) / recent.length,
  }));
};
