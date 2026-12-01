import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Activity, ChevronLeft, Dumbbell, FileMusic, ListMusic, Mic, Sparkles, Timer, type LucideIcon } from "lucide-react";
import { Button } from "../components/Button";
import { GlassCard } from "../components/GlassCard";
import { logSession } from "../lib/api";
import { CoachCard } from "./CoachCard";
import { ExercisesCard } from "./ExercisesCard";
import { Metronome } from "./Metronome";
import { PracticeTimer } from "./PracticeTimer";
import { RepertoireCard } from "./RepertoireCard";
import { TabViewer } from "./TabViewer";
import { Tuner } from "./Tuner";
import "./guitar.css";

const LoggedPractice = ({ onComplete }: { onComplete: (minutes: number) => void }) => {
  const [logged, setLogged] = useState<number | null>(null);
  const [failed, setFailed] = useState(false);

  const complete = async (minutes: number) => {
    onComplete(minutes);
    setLogged(null);
    setFailed(false);
    try {
      await logSession({ minutes });
      setLogged(minutes);
    } catch {
      setFailed(true);
    }
  };

  return (
    <>
      <PracticeTimer onComplete={(minutes) => void complete(minutes)} />
      {logged !== null && (
        <p role="status" className="t-subhead c-2">
          Logged {logged} min
        </p>
      )}
      {failed && (
        <p role="alert" className="field-error t-subhead">
          Couldn't log that session. Try again.
        </p>
      )}
    </>
  );
};

type Tool = { title: string; subtitle: string; icon: LucideIcon };

const TOOLS: Tool[] = [
  { title: "Metronome", subtitle: "Keep steady time", icon: Activity },
  { title: "Tuner", subtitle: "Tune with the microphone", icon: Mic },
  { title: "Timer", subtitle: "Log a practice session", icon: Timer },
  { title: "Tabs", subtitle: "Read and play along", icon: FileMusic },
  { title: "Repertoire", subtitle: "Songs you are learning", icon: ListMusic },
  { title: "Exercises", subtitle: "Drills with tempo goals", icon: Dumbbell },
  { title: "Coach", subtitle: "Ask your guitar coach", icon: Sparkles },
];

type Props = { onPracticeComplete?: (minutes: number) => void };

const renderTool = (title: string, onPracticeComplete: (minutes: number) => void): ReactNode => {
  switch (title) {
    case "Metronome":
      return <Metronome />;
    case "Tuner":
      return <Tuner />;
    case "Timer":
      return <LoggedPractice onComplete={onPracticeComplete} />;
    case "Tabs":
      return <TabViewer />;
    case "Repertoire":
      return <RepertoireCard />;
    case "Exercises":
      return <ExercisesCard />;
    default:
      return <CoachCard agent="guitar_coach" />;
  }
};

export const GuitarPage = ({ onPracticeComplete = () => undefined }: Props) => {
  const [open, setOpen] = useState<string | null>(null);
  const list = useRef<HTMLUListElement>(null);
  const returnTo = useRef<string | null>(null);
  const idPrefix = useId();

  useEffect(() => {
    if (open !== null || returnTo.current === null) return;
    list.current?.querySelector<HTMLElement>(`[data-tool="${returnTo.current}"]`)?.focus();
    returnTo.current = null;
  }, [open]);

  if (open !== null) {
    const close = () => {
      returnTo.current = open;
      setOpen(null);
    };
    return (
      <GlassCard label={open} className="stack-lg">
        <div className="card-head">
          <h2 className="t-headline">{open}</h2>
          <Button className="btn-quiet" onClick={close}>
            <ChevronLeft aria-hidden="true" className="btn-icon" />
            Back to Studio
          </Button>
        </div>
        {renderTool(open, onPracticeComplete)}
      </GlassCard>
    );
  }

  return (
    <ul ref={list} aria-label="Studio tools" className="studio-tiles">
      {TOOLS.map(({ title, subtitle, icon: Icon }) => (
        <li key={title}>
          <button type="button" data-tool={title} aria-label={title} aria-describedby={`${idPrefix}-${title}`} onClick={() => setOpen(title)} className="card studio-tile">
            <Icon aria-hidden="true" className="studio-tile-icon" />
            <span aria-hidden="true" className="t-headline">
              {title}
            </span>
            <span id={`${idPrefix}-${title}`} className="t-footnote c-2">
              {subtitle}
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
};
