import { Suspense, lazy, useEffect, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { CalendarDays, GraduationCap, LineChart, Music2, Search, Sprout, UserRound, type LucideIcon } from "lucide-react";
import { motion } from "motion/react";
import { GlassCard } from "./GlassCard";
import { LiquidDefs, LiquidGlass } from "./LiquidGlass";
import { TodayPage } from "./TodayPage";
import { DataCard } from "../settings/DataCard";
import { AppearanceCard } from "./AppearanceCard";
import { Button } from "./Button";
import { QuickAddForm } from "./QuickAddForm";
import { SkeletonCard } from "./SkeletonCard";
import { SegmentedSwitch } from "./SegmentedSwitch";
import { Sheet } from "./Sheet";
import type { Motion } from "../lib/theme";
import { signOut } from "../lib/api";
import { passkeysSupported } from "../lib/passkey";
import { snappy } from "../lib/motion";
import { useMotionAllowed } from "../lib/useMotionAllowed";
import { useTheme } from "../lib/useTheme";
import { SceneLayer } from "../scenes/SceneLayer";
import { sceneMode } from "../scenes/gating";

const TopicsPath = lazy(() => import("./TopicsPath").then((m) => ({ default: m.TopicsPath })));
const PlanPage = lazy(() => import("./PlanPage").then((m) => ({ default: m.PlanPage })));
const TracksPage = lazy(() => import("./TracksPage").then((m) => ({ default: m.TracksPage })));
const PasskeysCard = lazy(() => import("./PasskeysCard").then((m) => ({ default: m.PasskeysCard })));
const InsightsPage = lazy(() => import("../insights/InsightsPage").then((m) => ({ default: m.InsightsPage })));
const ChatPage = lazy(() => import("../chat/ChatPage").then((m) => ({ default: m.ChatPage })));
const AgentsPage = lazy(() => import("../agents/AgentsPage").then((m) => ({ default: m.AgentsPage })));
const CareerBoard = lazy(() => import("../career/CareerBoard").then((m) => ({ default: m.CareerBoard })));
const AiUsageCard = lazy(() => import("../settings/AiUsageCard").then((m) => ({ default: m.AiUsageCard })));
const GuitarPage = lazy(() => import("../guitar/GuitarPage").then((m) => ({ default: m.GuitarPage })));
const PracticePage = lazy(() => import("../interview/PracticePage").then((m) => ({ default: m.PracticePage })));
const RevisePage = lazy(() => import("../revision/RevisePage").then((m) => ({ default: m.RevisePage })));

type Page = "/" | "/learn" | "/progress" | "/studio";
type LearnSection = "review" | "practice" | "topics";

const destinations: { title: string; path: Page; icon: LucideIcon }[] = [
  { title: "Today", path: "/", icon: CalendarDays },
  { title: "Learn", path: "/learn", icon: GraduationCap },
  { title: "Progress", path: "/progress", icon: LineChart },
  { title: "Studio", path: "/studio", icon: Music2 },
];

const learnSections: { value: LearnSection; label: string }[] = [
  { value: "review", label: "Review" },
  { value: "practice", label: "Practice" },
  { value: "topics", label: "Topics" },
];

const todayViews = [
  { value: "day", label: "Day" },
  { value: "roadmap", label: "Roadmap" },
] as const;

const barSections = ["Ask AI", "Quick add", "Proposals", "Jump to"] as const;

const knownPaths = new Set(["/", "/learn", "/learn/review", "/learn/practice", "/learn/topics", "/progress", "/studio", "/profile"]);

const readPath = () => {
  const raw = window.location.pathname;
  const path = raw.length > 1 ? raw.replace(/\/+$/, "") : raw;
  if (knownPaths.has(path)) return path;
  window.history.replaceState({}, "", "/");
  return "/";
};

const pageOf = (path: string): Page => (path.startsWith("/learn") ? "/learn" : path === "/progress" || path === "/studio" ? path : "/");
const learnSectionOf = (path: string): LearnSection => (path === "/learn/practice" ? "practice" : path === "/learn/topics" ? "topics" : "review");

const dateFormat = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", weekday: "long", day: "numeric", month: "long" });
const isoFormat = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" });

type NavigatorHints = Navigator & { connection?: { saveData?: boolean }; deviceMemory?: number };

const useSceneMode = (motionSetting: Motion) => {
  const [reducedMotion, setReducedMotion] = useState(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches);

  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onChange = () => setReducedMotion(query.matches);
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
  }, []);

  const hints = navigator as NavigatorHints;
  return sceneMode({
    reducedMotion,
    motionSetting,
    saveData: hints.connection?.saveData === true,
    hardwareConcurrency: hints.hardwareConcurrency,
    deviceMemory: hints.deviceMemory,
    batterySaver: false,
  });
};

const Kept = ({ active, className, children }: { active: boolean; className?: string; children: ReactNode }) => {
  const [seen, setSeen] = useState(active);
  if (active && !seen) setSeen(true);
  return seen ? (
    <div hidden={!active} className={className}>
      {children}
    </div>
  ) : null;
};

const Lazy = ({ children }: { children: ReactNode }) => <Suspense fallback={<SkeletonCard />}>{children}</Suspense>;

const PageHead = ({ title, date }: { title: string; date: string }) => (
  <header className="page-head">
    <h1 className="t-title1">{title}</h1>
    <p className="t-callout c-2">{date}</p>
  </header>
);

const TodayDestination = ({ active, today, date }: { active: boolean; today: string; date: string }) => {
  const [view, setView] = useState<(typeof todayViews)[number]["value"]>("day");
  return (
    <Kept active={active} className="page">
      <PageHead title="Today" date={date} />
      <SegmentedSwitch label="Today view" options={todayViews} value={view} onChoose={setView} />
      <Kept active={view === "day"} className="stack">
        <TodayPage today={today} />
      </Kept>
      <Kept active={view === "roadmap"} className="stack">
        <Lazy>
          <PlanPage today={today} />
        </Lazy>
      </Kept>
    </Kept>
  );
};

const LearnDestination = ({ active, path, today, date, onSection }: { active: boolean; path: string; today: string; date: string; onSection: (section: LearnSection) => void }) => {
  const section = learnSectionOf(path);
  return (
    <Kept active={active} className="page">
      <PageHead title="Learn" date={date} />
      <SegmentedSwitch label="Learn section" options={learnSections} value={section} onChoose={onSection} />
      <Kept active={section === "review"} className="stack">
        <Lazy>
          <RevisePage today={today} />
        </Lazy>
      </Kept>
      <Kept active={section === "practice"} className="stack">
        <Lazy>
          <PracticePage />
        </Lazy>
      </Kept>
      <Kept active={section === "topics"} className="stack">
        <Lazy>
          <TopicsPath today={today} />
        </Lazy>
      </Kept>
    </Kept>
  );
};

const ProfileSheet = ({ onClose }: { onClose: () => void }) => (
  <Sheet label="Profile" onClose={onClose}>
    <div className="stack">
      <AppearanceCard />
      <Lazy>
        <TracksPage />
      </Lazy>
      <GlassCard className="stack-lg" label="AI usage">
        <h2 className="t-headline">AI usage</h2>
        <Lazy>
          <AiUsageCard />
        </Lazy>
      </GlassCard>
      {passkeysSupported() ? (
        <Lazy>
          <PasskeysCard />
        </Lazy>
      ) : (
        <GlassCard label="Passkeys">
          <h2 className="t-headline">Passkeys</h2>
          <p className="t-subhead c-2">This browser doesn&apos;t support passkeys.</p>
        </GlassCard>
      )}
      <DataCard />
      <GlassCard label="Account">
        <div className="card-head">
          <h2 className="t-headline">Account</h2>
          <Button className="btn-quiet" onClick={() => void signOut().then(() => window.location.reload())}>
            Sign out
          </Button>
        </div>
      </GlassCard>
    </div>
  </Sheet>
);

const CommandBar = ({ onClose, onJump, today }: { onClose: () => void; onJump: (path: string) => void; today: string }) => {
  const [section, setSection] = useState<(typeof barSections)[number]>("Ask AI");
  const jumps = [...destinations.map(({ title, path }) => ({ title, path: path as string })), { title: "Profile", path: "/profile" }];
  return (
    <Sheet label="Command bar" onClose={onClose} className="bar">
      <div role="tablist" aria-label="Command bar sections" className="seg-switch">
        {barSections.map((name) => (
          <button key={name} type="button" role="tab" aria-selected={section === name} onClick={() => setSection(name)} className="seg-switch-opt">
            {name}
          </button>
        ))}
      </div>
      <Kept active={section === "Ask AI"} className="stack">
        <Lazy>
          <ChatPage />
        </Lazy>
      </Kept>
      {section === "Quick add" && <QuickAddForm today={today} />}
      <Kept active={section === "Proposals"} className="stack">
        <Lazy>
          <AgentsPage />
        </Lazy>
      </Kept>
      {section === "Jump to" && (
        <ul className="jump-list">
          {jumps.map(({ title, path }) => (
            <li key={title}>
              <button type="button" onClick={() => onJump(path)} className="jump-item t-callout">
                {title}
              </button>
            </li>
          ))}
        </ul>
      )}
    </Sheet>
  );
};

export const AppShell = () => {
  const theme = useTheme();
  const settings = useSceneMode(theme.motion);
  const motionAllowed = useMotionAllowed();
  const [path, setPath] = useState(readPath);
  const [barOpen, setBarOpen] = useState(false);
  const lastPath = useRef("/");
  const learnPath = useRef("/learn");
  const openedInApp = useRef(false);

  const profileOpen = path === "/profile";
  if (!profileOpen) lastPath.current = path;
  if (path.startsWith("/learn")) learnPath.current = path;
  const page = pageOf(profileOpen ? lastPath.current : path);
  const [today, setToday] = useState(() => dateFormat.format(new Date()));
  const [isoToday, setIsoToday] = useState(() => isoFormat.format(new Date()));

  useEffect(() => {
    const refresh = () => {
      const now = new Date();
      setToday(dateFormat.format(now));
      setIsoToday(isoFormat.format(now));
    };
    const onVisible = () => document.visibilityState === "visible" && refresh();
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", refresh);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", refresh);
    };
  }, []);

  useEffect(() => {
    const onPop = () => setPath(readPath());
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setBarOpen(true);
      }
    };
    window.addEventListener("popstate", onPop);
    document.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("popstate", onPop);
      document.removeEventListener("keydown", onKey);
    };
  }, []);

  const navigate = (next: string) => {
    if (next === window.location.pathname) return;
    if (next === "/profile") openedInApp.current = true;
    window.history.pushState({}, "", next);
    setPath(next);
  };

  const select = (next: Page) => {
    if (next === page && !profileOpen) return;
    const apply = () => navigate(next);
    if (typeof document.startViewTransition === "function" && motionAllowed()) document.startViewTransition(() => flushSync(apply));
    else apply();
  };

  const onNavClick = (event: MouseEvent, next: Page) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
    event.preventDefault();
    select(next);
  };

  const closeProfile = () => {
    if (openedInApp.current) {
      openedInApp.current = false;
      window.history.back();
      return;
    }
    window.history.replaceState({}, "", lastPath.current);
    setPath(lastPath.current);
  };

  const jump = (next: string) => {
    setBarOpen(false);
    navigate(next);
  };

  return (
    <div className="app">
      <SceneLayer scene={theme.scene} settings={settings} />
      <LiquidDefs />
      <a href="#main" className="skip-link">
        Skip to content
      </a>

      <LiquidGlass as="nav" aria-label="Primary" className="nav">
        <div className="brand">
          <span aria-hidden="true" className="brand-mark">
            <Sprout />
          </span>
          <span className="t-headline">Growth</span>
        </div>
        {destinations.map(({ title, path: target, icon: Icon }) => {
          const active = target === page;
          return (
            <motion.a
              key={title}
              href={target}
              aria-current={active ? "page" : undefined}
              onClick={(event) => onNavClick(event, target)}
              whileTap={{ scale: 0.94 }}
              transition={snappy}
              className="nav-item"
            >
              {active && <motion.span layoutId="nav-pill" transition={snappy} aria-hidden="true" className="pill" />}
              <span className="nav-icon">
                <Icon aria-hidden="true" />
              </span>
              <span className="nav-label">{title}</span>
            </motion.a>
          );
        })}
      </LiquidGlass>

      <button type="button" aria-label="Search and ask" onClick={() => setBarOpen(true)} className="chrome-btn search-btn">
        <Search aria-hidden="true" />
      </button>
      <button type="button" aria-label="Profile" onClick={() => navigate("/profile")} className="chrome-btn profile-btn">
        <UserRound aria-hidden="true" />
      </button>

      <main id="main" className="main">
        <TodayDestination active={page === "/"} today={isoToday} date={today} />
        <LearnDestination active={page === "/learn"} path={learnPath.current} today={isoToday} date={today} onSection={(section) => navigate(`/learn/${section}`)} />
        <Kept active={page === "/progress"} className="page">
          <PageHead title="Progress" date={today} />
          <div className="stack">
            <Lazy>
              <InsightsPage today={isoToday} />
            </Lazy>
            <GlassCard className="stack-lg" label="Career">
              <h2 className="t-headline">Career</h2>
              <Lazy>
                <CareerBoard />
              </Lazy>
            </GlassCard>
          </div>
        </Kept>
        <Kept active={page === "/studio"} className="page">
          <PageHead title="Studio" date={today} />
          <div className="stack">
            <Lazy>
              <GuitarPage />
            </Lazy>
          </div>
        </Kept>
      </main>

      {profileOpen && <ProfileSheet onClose={closeProfile} />}
      {barOpen && <CommandBar onClose={() => setBarOpen(false)} onJump={jump} today={isoToday} />}
    </div>
  );
};
