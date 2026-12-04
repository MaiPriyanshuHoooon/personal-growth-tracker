import { Suspense, lazy, useEffect, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { ChevronDown, Sprout } from "lucide-react";
import { motion } from "motion/react";
import { TodayPage } from "./TodayPage";
import { AppearanceMenu } from "./AppearanceMenu";
import { SkeletonCard } from "./SkeletonCard";
import { SegmentedSwitch } from "./SegmentedSwitch";
import { LiquidDefs } from "./LiquidGlass";
import { chatIdOf, entryPath, modules, resolveRoute, type AppModule } from "./modules";
import { ChatHistoryNav } from "../chat/ChatHistoryNav";
import { appliedRoute, appliedSummary } from "./appliedRoute";
import type { Proposal } from "@pgt/contracts";
import { DATA_REFRESHED } from "../lib/api";
import { resetPractice } from "../guitar/practiceStore";
import type { ProgressSection } from "../insights/InsightsPage";
import type { Motion } from "../lib/theme";
import { snappy } from "../lib/motion";
import { useTheme } from "../lib/useTheme";
import { SceneLayer } from "../scenes/SceneLayer";
import { sceneMode } from "../scenes/gating";

const loaders = {
  topics: () => import("./TopicsPath").then((m) => ({ default: m.TopicsPath })),
  plan: () => import("./PlanPage").then((m) => ({ default: m.PlanPage })),
  editor: () => import("./RoadmapEditor").then((m) => ({ default: m.RoadmapEditor })),
  insights: () => import("../insights/InsightsPage").then((m) => ({ default: m.InsightsPage })),
  chat: () => import("../chat/ChatPage").then((m) => ({ default: m.ChatPage })),
  career: () => import("../career/CareerBoard").then((m) => ({ default: m.CareerBoard })),
  studio: () => import("../guitar/GuitarPage").then((m) => ({ default: m.StudioTool })),
  settings: () => import("../settings/SettingsPage").then((m) => ({ default: m.SettingsPage })),
  practice: () => import("../interview/PracticePage").then((m) => ({ default: m.PracticePage })),
  revise: () => import("../revision/RevisePage").then((m) => ({ default: m.RevisePage })),
};

const TopicsPath = lazy(loaders.topics);
const PlanPage = lazy(loaders.plan);
const RoadmapEditor = lazy(loaders.editor);
const InsightsPage = lazy(loaders.insights);
const ChatPage = lazy(loaders.chat);
const CareerBoard = lazy(loaders.career);
const StudioTool = lazy(loaders.studio);
const SettingsPage = lazy(loaders.settings);
const PracticePage = lazy(loaders.practice);
const RevisePage = lazy(loaders.revise);

const whenIdle = (task: () => void) => {
  if (typeof window.requestIdleCallback === "function") {
    const handle = window.requestIdleCallback(task, { timeout: 4000 });
    return () => window.cancelIdleCallback?.(handle);
  }
  const handle = window.setTimeout(task, 1500);
  return () => window.clearTimeout(handle);
};

const preloadPages = () => Object.values(loaders).forEach((load) => void load().catch(() => undefined));

const progressSections: Record<string, ProgressSection> = { "/progress": "overview", "/progress/activity": "activity", "/progress/charts": "charts" };

const phone = () => window.matchMedia("(max-width: 767px)").matches;

const normalise = (raw: string) => (raw.length > 1 ? raw.replace(/\/+$/, "") : raw);

const readPath = () => {
  const path = normalise(window.location.pathname);
  if (path === "/profile") {
    window.history.replaceState({}, "", "/settings");
    return "/settings";
  }
  if (path === "/agents" || path.startsWith("/agents/")) {
    window.history.replaceState({}, "", "/chat");
    return "/chat";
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
    narrowScreen: window.matchMedia("(max-width: 767px)").matches,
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
      <h1 className="t-title1">{(resolveRoute(path)?.module.id === module.id && resolveRoute(path)?.sub?.title) || module.title}</h1>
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
  onOpenThread: (id: string | null) => void;
};

const NavItem = ({ module, path, expandedId, onModule, onLink, onOpenThread }: NavProps & { module: AppModule }) => {
  const route = resolveRoute(path);
  const active = route?.module.id === module.id;
  const selected = (expandedId ?? route?.module.id) === module.id;
  const Icon = module.icon;
  const inner = (
    <>
      {selected && <motion.span layoutId="nav-pill" transition={snappy} aria-hidden="true" className="pill" />}
      <span className="nav-icon">
        <Icon aria-hidden="true" />
      </span>
      <span className="nav-label">{module.title}</span>
    </>
  );

  if (module.subs.length === 0 && !module.history) {
    return (
      <motion.a href={entryPath(module)} aria-current={active ? "page" : undefined} data-active={selected || undefined} onClick={(event) => onLink(event, entryPath(module))} whileTap={{ scale: 0.94 }} transition={snappy} className="nav-item">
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
        data-active={selected || undefined}
        onClick={() => onModule(module)}
        whileTap={{ scale: 0.94 }}
        transition={snappy}
        className="nav-item"
      >
        {inner}
        <ChevronDown aria-hidden="true" className="nav-chevron" />
      </motion.button>
      {module.history ? (
        <div id={`nav-sub-${module.id}`} hidden={!expanded} className="nav-sub nav-history">
          {expanded && <ChatHistoryNav activeId={chatIdOf(path)} onOpen={onOpenThread} />}
        </div>
      ) : (
      <ul id={`nav-sub-${module.id}`} hidden={!expanded} className="nav-sub">
        {module.subs.map((sub) => (
          <li key={sub.path}>
            <a href={sub.path} aria-current={path === sub.path || (active && route?.sub?.path === sub.path) ? "page" : undefined} onClick={(event) => onLink(event, sub.path)} className="nav-sub-item">
              {sub.title}
            </a>
          </li>
        ))}
      </ul>
      )}
    </div>
  );
};

export const AppShell = () => {
  const theme = useTheme();
  const settings = useSceneMode(theme.motion);
  const [path, setPath] = useState(readPath);
  const [expandedId, setExpandedId] = useState<string | null>(() => resolveRoute(path)?.module.id ?? null);
  const [routed, setRouted] = useState(false);
  const [dataVersion, setDataVersion] = useState(0);
  const [chatKey, setChatKey] = useState(0);
  const [applied, setApplied] = useState<{ path: string; text: string } | null>(null);
  const [today, setToday] = useState(() => dateFormat.format(new Date()));
  const [isoToday, setIsoToday] = useState(() => isoFormat.format(new Date()));

  const route = resolveRoute(path) ?? { module: moduleById("today"), sub: null };
  const active = route.module.id;
  const subPath = route.sub?.path ?? null;
  const [chatId, setChatId] = useState(() => chatIdOf(path));
  if (active === "chat" && chatIdOf(path) !== chatId) setChatId(chatIdOf(path));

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
      const next = readPath();
      setApplied(null);
      setPath(next);
      setExpandedId(resolveRoute(next)?.module.id ?? null);
    };
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        navigateRef.current("/chat");
      }
    };
    window.addEventListener("popstate", onPop);
    document.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("popstate", onPop);
      document.removeEventListener("keydown", onKey);
    };
  }, []);

  useEffect(() => ((navigator as NavigatorHints).connection?.saveData ? undefined : whenIdle(preloadPages)), []);

  useEffect(() => resetPractice, []);

  useEffect(() => {
    let timer = 0;
    const onRefreshed = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setDataVersion((version) => version + 1), 250);
    };
    window.addEventListener(DATA_REFRESHED, onRefreshed);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener(DATA_REFRESHED, onRefreshed);
    };
  }, []);

  const navigate = (next: string) => {
    setApplied((current) => (current?.path === next ? current : null));
    const module = resolveRoute(next)?.module;
    if (module) setExpandedId((current) => (current === module.id ? current : module.subs.length > 0 || module.history ? module.id : null));
    if (next === window.location.pathname) return;
    window.history.pushState({}, "", next);
    setPath(next);
    setRouted(true);
  };
  const openThread = (id: string | null) => {
    setChatKey((key) => key + 1);
    navigate(id ? `/chat/${id}` : "/chat");
  };
  const onApplied = (proposal: Proposal) => {
    const destination = appliedRoute(proposal).path;
    setDataVersion((version) => version + 1);
    setApplied({ path: destination, text: appliedSummary(proposal) });
    navigate(destination);
  };
  const navigateRef = useRef(navigate);
  navigateRef.current = navigate;

  const onLink = (event: MouseEvent, next: string) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
    event.preventDefault();
    navigate(next);
  };

  const onModule = (module: AppModule) => {
    if (phone()) return navigate(entryPath(module));
    if (module.history && active !== module.id) {
      setExpandedId(module.id);
      return navigate(entryPath(module));
    }
    setExpandedId((current) => (current === module.id ? null : module.id));
  };

  const head = (module: AppModule): Head => ({ module, path, date: today, onNavigate: navigate });
  const navProps = { path, expandedId, onModule, onLink, onOpenThread: openThread };
  const pinned = modules.slice(-1);
  const primary = modules.slice(0, -1);

  return (
    <div className="app" data-routed={routed || undefined}>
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
      </div>

      <main id="main" className="main">
        {applied?.path === path && (
          <p role="status" aria-label="Assistant change applied" className="applied-banner t-subhead">
            <span className="t-headline">Done by the assistant</span>
            {applied.text}
          </p>
        )}
        <Kept active={active === "today"} className="page">
          <PageHead {...head(moduleById("today"))} />
          <div className="stack">
            <TodayPage key={dataVersion} today={isoToday} />
          </div>
        </Kept>
        <Kept active={active === "roadmap"} className="page">
          <PageHead {...head(moduleById("roadmap"))} />
          <Kept active={active === "roadmap" && subPath === "/roadmap"} className="stack">
            <Lazy>
              <PlanPage key={dataVersion} today={isoToday} />
            </Lazy>
          </Kept>
          <Kept active={active === "roadmap" && subPath === "/roadmap/edit"} className="stack">
            <Lazy>
              <RoadmapEditor key={dataVersion} today={isoToday} />
            </Lazy>
          </Kept>
        </Kept>
        <Kept active={active === "learn"} className="page">
          <PageHead {...head(moduleById("learn"))} />
          <Kept active={active === "learn" && subPath === "/learn/review"} className="stack">
            <Lazy>
              <RevisePage key={dataVersion} today={isoToday} />
            </Lazy>
          </Kept>
          <Kept active={active === "learn" && subPath === "/learn/practice"} className="stack">
            <Lazy>
              <PracticePage />
            </Lazy>
          </Kept>
          <Kept active={active === "learn" && subPath === "/learn/topics"} className="stack">
            <Lazy>
              <TopicsPath key={dataVersion} today={isoToday} />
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
        <Kept active={active === "chat"} className="page page-chat">
          <PageHead {...head(moduleById("chat"))} />
          {phone() && (
            <details className="chat-mobile-history">
              <summary className="t-subhead">History</summary>
              <ChatHistoryNav activeId={chatIdOf(path)} onOpen={openThread} />
            </details>
          )}
          <Lazy>
            <ChatPage key={chatKey} conversationId={chatId} onConversation={(id) => navigate(`/chat/${id}`)} onApplied={onApplied} />
          </Lazy>
        </Kept>
        <Kept active={active === "progress"} className="page">
          <PageHead {...head(moduleById("progress"))} />
          {Object.entries(progressSections).map(([sectionPath, section]) => (
            <Kept key={section} active={active === "progress" && subPath === sectionPath} className="stack">
              <Lazy>
                <InsightsPage key={dataVersion} today={isoToday} section={section} />
              </Lazy>
            </Kept>
          ))}
        </Kept>
        <Kept active={active === "career"} className="page">
          <PageHead {...head(moduleById("career"))} />
          <div className="stack">
            <Lazy>
              <CareerBoard key={dataVersion} />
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

    </div>
  );
};
