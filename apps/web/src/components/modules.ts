import { Bot, Briefcase, CalendarDays, GraduationCap, LineChart, Music2, Route, Settings, type LucideIcon } from "lucide-react";
import type { CoachAgent } from "@pgt/contracts";

export type SubItem = { title: string; path: string };
export type AppModule = { id: string; title: string; base: string; icon: LucideIcon; subs: readonly SubItem[] };

export const modules: readonly AppModule[] = [
  { id: "today", title: "Today", base: "/", icon: CalendarDays, subs: [] },
  {
    id: "roadmap",
    title: "Roadmap",
    base: "/roadmap",
    icon: Route,
    subs: [
      { title: "Plan", path: "/roadmap" },
      { title: "Customize", path: "/roadmap/edit" },
    ],
  },
  {
    id: "learn",
    title: "Learn",
    base: "/learn",
    icon: GraduationCap,
    subs: [
      { title: "Review", path: "/learn/review" },
      { title: "Practice", path: "/learn/practice" },
      { title: "Topics", path: "/learn/topics" },
    ],
  },
  {
    id: "studio",
    title: "Studio",
    base: "/studio",
    icon: Music2,
    subs: [
      { title: "Tuner", path: "/studio/tuner" },
      { title: "Metronome", path: "/studio/metronome" },
      { title: "Timer", path: "/studio/timer" },
      { title: "Exercises", path: "/studio/exercises" },
      { title: "Repertoire", path: "/studio/repertoire" },
      { title: "Tabs", path: "/studio/tabs" },
    ],
  },
  {
    id: "agents",
    title: "AI Agents",
    base: "/agents",
    icon: Bot,
    subs: [
      { title: "Guitar coach", path: "/agents/guitar-coach" },
      { title: "Planner", path: "/agents/planner" },
      { title: "Skill architect", path: "/agents/skill-architect" },
      { title: "Revision coach", path: "/agents/revision-coach" },
      { title: "Insights analyst", path: "/agents/insights-analyst" },
      { title: "Career coach", path: "/agents/career-coach" },
    ],
  },
  { id: "progress", title: "Progress", base: "/progress", icon: LineChart, subs: [] },
  { id: "career", title: "Career", base: "/career", icon: Briefcase, subs: [] },
  { id: "settings", title: "Settings", base: "/settings", icon: Settings, subs: [] },
];

export const entryPath = (module: AppModule) => module.subs[0]?.path ?? module.base;

export type Route = { module: AppModule; sub: SubItem | null };

export const resolveRoute = (path: string): Route | null => {
  for (const module of modules) {
    if (path === module.base) return { module, sub: module.subs[0] ?? null };
    const sub = module.subs.find((candidate) => candidate.path === path);
    if (sub) return { module, sub };
  }
  return null;
};

export const agentOf: Record<string, CoachAgent> = {
  "/agents/guitar-coach": "guitar_coach",
  "/agents/planner": "planner",
  "/agents/skill-architect": "skill_architect",
  "/agents/revision-coach": "revision_coach",
  "/agents/insights-analyst": "insights_analyst",
  "/agents/career-coach": "career_coach",
};
