import { Suspense, lazy, useEffect, useRef, useState, type CSSProperties, type MouseEvent, type ReactNode } from "react";
import { ChevronDown, MessageSquare, Sprout } from "lucide-react";
import { motion } from "motion/react";
import { TodayPage } from "./TodayPage";
import { AppearanceMenu } from "./AppearanceMenu";
import { SkeletonCard } from "./SkeletonCard";
import { SegmentedSwitch } from "./SegmentedSwitch";
import { LiquidDefs } from "./LiquidGlass";
import { agentOf, entryPath, modules, resolveRoute, type AppModule } from "./modules";
import { ChatPanel } from "../chat/ChatPanel";
import { useChatWidth } from "../chat/chatWidth";
import type { Motion } from "../lib/theme";
import { snappy } from "../lib/motion";
import { useTheme } from "../lib/useTheme";
import { SceneLayer } from "../scenes/SceneLayer";
import { sceneMode } from "../scenes/gating";

const TopicsPath = lazy(() => import("./TopicsPath").then((m) => ({ default: m.TopicsPath })));
const PlanPage = lazy(() => import("./PlanPage").then((m) => ({ default: m.PlanPage })));
const RoadmapEditor = lazy(() => import("./RoadmapEditor").then((m) => ({ default: m.RoadmapEditor })));
const InsightsPage = lazy(() => import("../insights/InsightsPage").then((m) => ({ default: m.InsightsPage })));
const CoachCard = lazy(() => import("../guitar/CoachCard").then((m) => ({ default: m.CoachCard })));
const CareerBoard = lazy(() => import("../career/CareerBoard").then((m) => ({ default: m.CareerBoard })));
const StudioTool = lazy(() => import("../guitar/GuitarPage").then((m) => ({ default: m.StudioTool })));
const SettingsPage = lazy(() => import("../settings/SettingsPage").then((m) => ({ default: m.SettingsPage })));
const PracticePage = lazy(() => import("../interview/PracticePage").then((m) => ({ default: m.PracticePage })));
const RevisePage = lazy(() => import("../revision/RevisePage").then((m) => ({ default: m.RevisePage })));

const normalise = (raw: string) => (raw.length > 1 ? raw.replace(/\/+$/, "") : raw);

const readPath = () => {
  const path = normalise(window.location.pathname);
  if (path === "/profile") {
    window.history.replaceState({}, "", "/settings");
    return "/settings";
  }
  if (resolveRoute(path)) return path;
  window.history.replaceState({}, "", "/");
  return "/";
};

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

type Head = { module: AppModule; path: string; date: string; onNavigate: (path: string) => void };

const PageHead = ({ module, path, date, onNavigate }: Head) => (
  <>
    <header className="page-head">
      <h1 className="t-title1">{module.title}</h1>
      <p className="t-callout c-2">{date}</p>
    </header>
    {module.subs.length > 0 && (
      <SegmentedSwitch
        label={`${module.title} section`}
        className="sub-switch"
        options={module.subs.map((sub) => ({ value: sub.path, label: sub.title }))}
        value={resolveRoute(path)?.sub?.path ?? entryPath(module)}
        onChoose={onNavigate}
      />
    )}
  </>
);

const moduleById = (id: string) => modules.find((module) => module.id === id) as AppModule;

type NavProps = {
  path: string;
  expandedId: string | null;
  onModule: (module: AppModule) => void;
  onLink: (event: MouseEvent, path: string) => void;
};

const NavItem = ({ module, path, expandedId, onModule, onLink }: NavProps & { module: AppModule }) => {
  const route = resolveRoute(path);
  const active = route?.module.id === module.id;
  const Icon = module.icon;
  const inner = (
    <>
      {active && <motion.span layoutId="nav-pill" transition={snappy} aria-hidden="true" className="pill" />}
      <span className="nav-icon">
        <Icon aria-hidden="true" />
      </span>
      <span className="nav-label">{module.title}</span>
    </>
  );

  if (module.subs.length === 0) {
    return (
      <motion.a href={entryPath(module)} aria-current={active ? "page" : undefined} onClick={(event) => onLink(event, entryPath(module))} whileTap={{ scale: 0.94 }} transition={snappy} className="nav-item">
        {inner}
      </motion.a>
    );
  }

  const expanded = expandedId === module.id;
  return (
    <div className="nav-group">
      <motion.button
        type="button"
        aria-expanded={expanded}
        aria-controls={`nav-sub-${module.id}`}
        data-active={active || undefined}
        onClick={() => onModule(module)}
        whileTap={{ scale: 0.94 }}
        transition={snappy}
        className="nav-item"
      >
        {inner}
        <ChevronDown aria-hidden="true" className="nav-chevron" />
      </motion.button>
      <ul id={`nav-sub-${module.id}`} hidden={!expanded} className="nav-sub">
        {module.subs.map((sub) => (
          <li key={sub.path}>
            <a href={sub.path} aria-current={path === sub.path || (active && route?.sub?.path === sub.path) ? "page" : undefined} onClick={(event) => onLink(event, sub.path)} className="nav-sub-item">
              {sub.title}
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
};

export const AppShell = () => {
  const theme = useTheme();
  const settings = useSceneMode(theme.motion);
  const [path, setPath] = useState(readPath);
  const [collapsed, setCollapsed] = useState(false);
  const [routed, setRouted] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [chatWidth, setChatWidth] = useChatWidth();
  const chatButton = useRef<HTMLButtonElement>(null);
  const chatWasOpen = useRef(false);
  const [today, setToday] = useState(() => dateFormat.format(new Date()));
  const [isoToday, setIsoToday] = useState(() => isoFormat.format(new Date()));

  const route = resolveRoute(path) ?? { module: moduleById("today"), sub: null };
  const active = route.module.id;
  const subPath = route.sub?.path ?? null;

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
    const onPop = () => {
      setPath(readPath());
      setCollapsed(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setChatOpen((open) => !open);
      }
    };
    window.addEventListener("popstate", onPop);
    document.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("popstate", onPop);
      document.removeEventListener("keydown", onKey);
    };
  }, []);

  useEffect(() => {
    if (!chatOpen && chatWasOpen.current) chatButton.current?.focus();
    chatWasOpen.current = chatOpen;
  }, [chatOpen]);

  const navigate = (next: string) => {
    setCollapsed(false);
    if (next === window.location.pathname) return;
    window.history.pushState({}, "", next);
    setPath(next);
    setRouted(true);
  };

  const onLink = (event: MouseEvent, next: string) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
    event.preventDefault();
    navigate(next);
  };

  const onModule = (module: AppModule) => {
    if (module.id === active) setCollapsed((current) => !current);
    else navigate(entryPath(module));
  };

  const head = (module: AppModule): Head => ({ module, path, date: today, onNavigate: navigate });
  const expandedId = collapsed ? null : active;
  const navProps = { path, expandedId, onModule, onLink };
  const pinned = modules.slice(-1);
  const primary = modules.slice(0, -1);

  return (
    <div className="app" data-routed={routed || undefined} data-chat={chatOpen ? "open" : undefined} style={{ "--chat-w": `${chatWidth}px` } as CSSProperties}>
      <SceneLayer scene={theme.scene} settings={settings} />
      <LiquidDefs />
      <a href="#main" className="skip-link">
        Skip to content
      </a>

      <nav aria-label="Primary" className="nav">
        <div className="brand">
          <span aria-hidden="true" className="brand-mark">
            <Sprout />
          </span>
          <span className="t-headline">Personal Growth Tracker</span>
        </div>
        {primary.map((module) => (
          <NavItem key={module.id} module={module} {...navProps} />
        ))}
        <div className="nav-pinned">
          {pinned.map((module) => (
            <NavItem key={module.id} module={module} {...navProps} />
          ))}
        </div>
      </nav>

      <div className="chrome">
        <AppearanceMenu />
        <button ref={chatButton} type="button" aria-label="Chat" aria-expanded={chatOpen} onClick={() => setChatOpen((open) => !open)} className="chrome-btn">
          <MessageSquare aria-hidden="true" />
        </button>
      </div>

      <main id="main" className="main">
        <Kept active={active === "today"} className="page">
          <PageHead {...head(moduleById("today"))} />
          <div className="stack">
            <TodayPage today={isoToday} />
          </div>
        </Kept>
        <Kept active={active === "roadmap"} className="page">
          <PageHead {...head(moduleById("roadmap"))} />
          <Kept active={active === "roadmap" && subPath === "/roadmap"} className="stack">
            <Lazy>
              <PlanPage today={isoToday} />
            </Lazy>
          </Kept>
          <Kept active={active === "roadmap" && subPath === "/roadmap/edit"} className="stack">
            <Lazy>
              <RoadmapEditor />
            </Lazy>
          </Kept>
        </Kept>
        <Kept active={active === "learn"} className="page">
          <PageHead {...head(moduleById("learn"))} />
          <Kept active={active === "learn" && subPath === "/learn/review"} className="stack">
            <Lazy>
              <RevisePage today={isoToday} />
            </Lazy>
          </Kept>
          <Kept active={active === "learn" && subPath === "/learn/practice"} className="stack">
            <Lazy>
              <PracticePage />
            </Lazy>
          </Kept>
          <Kept active={active === "learn" && subPath === "/learn/topics"} className="stack">
            <Lazy>
              <TopicsPath today={isoToday} />
            </Lazy>
          </Kept>
        </Kept>
        {active === "studio" && (
          <div className="page">
            <PageHead {...head(moduleById("studio"))} />
            <div className="stack">
              <Lazy>
                <StudioTool key={subPath} tool={route.sub?.title ?? "Tuner"} />
              </Lazy>
            </div>
          </div>
        )}
        {active === "agents" && (
          <div className="page">
            <PageHead {...head(moduleById("agents"))} />
            <div className="stack">
              <Lazy>
                <CoachCard key={subPath} agent={(subPath !== null && agentOf[subPath]) || "guitar_coach"} />
              </Lazy>
            </div>
          </div>
        )}
        <Kept active={active === "progress"} className="page">
          <PageHead {...head(moduleById("progress"))} />
          <div className="stack">
            <Lazy>
              <InsightsPage today={isoToday} />
            </Lazy>
          </div>
        </Kept>
        <Kept active={active === "career"} className="page">
          <PageHead {...head(moduleById("career"))} />
          <div className="stack">
            <Lazy>
              <CareerBoard />
            </Lazy>
          </div>
        </Kept>
        {active === "settings" && (
          <div className="page">
            <PageHead {...head(moduleById("settings"))} />
            <Lazy>
              <SettingsPage />
            </Lazy>
          </div>
        )}
      </main>

      {chatOpen && <ChatPanel width={chatWidth} onResize={setChatWidth} onClose={() => setChatOpen(false)} />}
    </div>
  );
};
