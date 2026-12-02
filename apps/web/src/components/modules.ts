import { Briefcase, CalendarDays, GraduationCap, LineChart, MessageSquare, Music2, Route, Settings, type LucideIcon } from "lucide-react";

export type SubItem = { title: string; path: string };
export type AppModule = { id: string; title: string; base: string; icon: LucideIcon; subs: readonly SubItem[]; history?: true };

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
      { title: "Practice", path: "/studio/practice" },
      { title: "Tabs", path: "/studio/tabs" },
    ],
  },
  { id: "chat", title: "Chat", base: "/chat", icon: MessageSquare, subs: [], history: true },
  {
    id: "progress",
    title: "Progress",
    base: "/progress",
    icon: LineChart,
    subs: [
      { title: "Overview", path: "/progress" },
      { title: "Activity", path: "/progress/activity" },
      { title: "Charts", path: "/progress/charts" },
    ],
  },
  { id: "career", title: "Career", base: "/career", icon: Briefcase, subs: [] },
  { id: "settings", title: "Settings", base: "/settings", icon: Settings, subs: [] },
];

export const entryPath = (module: AppModule) => module.subs[0]?.path ?? module.base;

export type Route = { module: AppModule; sub: SubItem | null };

const chatThread = /^\/chat\/[0-9a-f-]{36}$/i;

export const chatIdOf = (path: string) => (chatThread.test(path) ? path.slice("/chat/".length) : null);

export const resolveRoute = (path: string): Route | null => {
  if (chatIdOf(path)) return { module: modules.find((module) => module.id === "chat") as AppModule, sub: null };
  for (const module of modules) {
    if (path === module.base) return { module, sub: module.subs[0] ?? null };
    const sub = module.subs.find((candidate) => candidate.path === path);
    if (sub) return { module, sub };
  }
  return null;
};
