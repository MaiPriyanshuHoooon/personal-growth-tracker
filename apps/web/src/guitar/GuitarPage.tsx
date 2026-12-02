import { useState, type ReactNode } from "react";
import { GlassCard } from "../components/GlassCard";
import { logSession } from "../lib/api";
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

const ignore = () => undefined;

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
    default:
      return <ExercisesCard />;
  }
};

export const StudioTool = ({ tool, onPracticeComplete = ignore }: { tool: string; onPracticeComplete?: (minutes: number) => void }) => (
  <GlassCard label={tool} className="stack-lg">
    <h2 className="t-headline">{tool}</h2>
    {renderTool(tool, onPracticeComplete)}
  </GlassCard>
);
