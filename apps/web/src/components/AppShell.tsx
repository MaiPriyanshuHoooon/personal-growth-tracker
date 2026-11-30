import { useEffect, useMemo, useState } from "react";
import { flushSync } from "react-dom";
import { CalendarDays, CalendarRange, Ellipsis, Layers, LineChart, Sprout, type LucideIcon } from "lucide-react";
import { motion } from "motion/react";
import { GlassCard } from "./GlassCard";
import { LiquidDefs, LiquidGlass } from "./LiquidGlass";
import { TodayPage } from "./TodayPage";
import { InsightsPage } from "../insights/InsightsPage";
import { PlanPage } from "./PlanPage";
import { PasskeysCard } from "./PasskeysCard";
import { TracksPage } from "./TracksPage";
import { ChatPage } from "../chat/ChatPage";
import { AgentsPage } from "../agents/AgentsPage";
import { CareerBoard } from "../career/CareerBoard";
import { AiUsageCard } from "../settings/AiUsageCard";
import { GuitarPage } from "../guitar/GuitarPage";
import { PracticePage } from "../interview/PracticePage";
import { RevisePage } from "../revision/RevisePage";
import { Button } from "./Button";
import type { Motion } from "../lib/theme";
import { signOut } from "../lib/api";
import { rise, snappy, stagger } from "../lib/motion";
import { useMotionAllowed } from "../lib/useMotionAllowed";
import { useTheme } from "../lib/useTheme";
import { SceneLayer } from "../scenes/SceneLayer";
import { sceneMode } from "../scenes/gating";

const pages: { title: string; icon: LucideIcon }[] = [
  { title: "Today", icon: CalendarDays },
  { title: "Plan", icon: CalendarRange },
  { title: "Revise", icon: Layers },
  { title: "Insights", icon: LineChart },
  { title: "More", icon: Ellipsis },
];

const dateFormat = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", weekday: "long", day: "numeric", month: "long" });
const isoFormat = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" });

const useCompactOnScroll = () => {
  const [compact, setCompact] = useState(false);

  useEffect(() => {
    const phone = window.matchMedia("(max-width: 767px)");
    let last = window.scrollY;
    const onScroll = () => {
      const y = window.scrollY;
      const delta = y - last;
      if (!phone.matches || Math.abs(delta) < 8) return;
      last = y;
      setCompact(delta > 0 && y > 48);
    };
    const onChange = () => setCompact(false);
    window.addEventListener("scroll", onScroll, { passive: true });
    phone.addEventListener("change", onChange);
    return () => {
      window.removeEventListener("scroll", onScroll);
      phone.removeEventListener("change", onChange);
    };
  }, []);

  return [compact, setCompact] as const;
};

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

export const AppShell = () => {
  const theme = useTheme();
  const mode = useSceneMode(theme.motion);
  const [current, setCurrent] = useState("Today");
  const [compact, setCompact] = useCompactOnScroll();
  const motionAllowed = useMotionAllowed();

  const select = (title: string) => {
    if (title === current) return;
    if (typeof document.startViewTransition === "function" && motionAllowed()) document.startViewTransition(() => flushSync(() => setCurrent(title)));
    else setCurrent(title);
  };
  const today = useMemo(() => dateFormat.format(new Date()), []);
  const isoToday = useMemo(() => isoFormat.format(new Date()), []);

  return (
    <div className="app">
      <SceneLayer scene={theme.scene} mode={mode} />
      <LiquidDefs />
      <a href="#main" className="skip-link">
        Skip to content
      </a>

      <LiquidGlass
        as="nav"
        aria-label="Primary"
        className="nav"
        animate={{ scale: compact ? 0.86 : 1 }}
        transition={snappy}
        onFocus={() => setCompact(false)}
      >
        <div className="brand">
          <span aria-hidden="true" className="brand-mark">
            <Sprout />
          </span>
          <span className="t-headline">Growth</span>
        </div>
        {pages.map(({ title, icon: Icon }) => {
          const active = title === current;
          return (
            <motion.button
              key={title}
              type="button"
              aria-current={active ? "page" : undefined}
              onClick={() => select(title)}
              whileTap={{ scale: 0.94 }}
              transition={snappy}
              className="nav-item"
            >
              {active && <motion.span layoutId="nav-pill" transition={snappy} aria-hidden="true" className="pill" />}
              <motion.span className="nav-icon" animate={{ y: compact ? 8 : 0 }} transition={snappy}>
                <Icon aria-hidden="true" />
              </motion.span>
              <motion.span className="nav-label" animate={{ opacity: compact ? 0 : 1 }} transition={snappy}>
                {title}
              </motion.span>
            </motion.button>
          );
        })}
      </LiquidGlass>

      <main id="main" className="main">
        <motion.div key={current} variants={stagger} initial="hidden" animate="show" className="stack">
          <motion.header variants={rise} className="page-head span-2">
            <h1 className="t-title1">{current}</h1>
            <p className="t-callout c-2">{today}</p>
          </motion.header>
          {current === "Today" ? (
            <TodayPage today={isoToday} />
          ) : current === "Plan" ? (
            <PlanPage today={isoToday} />
          ) : current === "Revise" ? (
            <>
              <RevisePage today={isoToday} />
              <PracticePage />
            </>
          ) : current === "Insights" ? (
            <InsightsPage today={isoToday} />
          ) : current === "More" ? (
            <>
              <TracksPage />
              <ChatPage />
              <GuitarPage />
              <GlassCard className="span-2 stack-lg" label="Career board">
                <h2 className="t-headline">Career board</h2>
                <CareerBoard />
              </GlassCard>
              <GlassCard className="span-2 stack-lg" label="Agents">
                <h2 className="t-headline">Agents</h2>
                <AgentsPage />
              </GlassCard>
              <GlassCard className="span-2 stack-lg" label="AI usage">
                <h2 className="t-headline">AI usage</h2>
                <AiUsageCard />
              </GlassCard>
              <GlassCard className="span-2" label="Account">
                <div className="card-head">
                  <h2 className="t-headline">Account</h2>
                  <Button className="btn-quiet" onClick={() => void signOut().then(() => window.location.reload())}>
                    Sign out
                  </Button>
                </div>
              </GlassCard>
              <PasskeysCard />
            </>
          ) : (
            <GlassCard className="span-2" label={`${current} placeholder`}>
              <h2 className="t-headline">{current}</h2>
              <p className="t-subhead c-3">Arriving in a later milestone.</p>
            </GlassCard>
          )}
        </motion.div>
      </main>
    </div>
  );
};
