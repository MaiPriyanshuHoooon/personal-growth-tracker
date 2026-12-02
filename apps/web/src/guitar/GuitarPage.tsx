import { useState, type ReactNode } from "react";
import { GlassCard } from "../components/GlassCard";
import { logSession } from "../lib/api";
import { Button } from "../components/Button";
import { Metronome } from "./Metronome";
import { PracticeTimer } from "./PracticeTimer";
import { startMetronome, startTimer, usePractice } from "./practiceStore";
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

const PracticeSession = ({ onComplete }: { onComplete: (minutes: number) => void }) => {
  const { running, startedAt } = usePractice();

  return (
    <>
      <LoggedPractice onComplete={onComplete} />
      <Button
        className="btn-quiet"
        disabled={running && startedAt !== null}
        onClick={() => {
          startTimer();
          startMetronome();
        }}
      >
        Start both
      </Button>
      <Metronome />
    </>
  );
};

const ignore = () => undefined;

const renderTool = (title: string, onPracticeComplete: (minutes: number) => void): ReactNode => {
  switch (title) {
    case "Tuner":
      return <Tuner />;
    case "Practice":
      return <PracticeSession onComplete={onPracticeComplete} />;
    default:
      return <TabViewer />;
  }
};

export const StudioTool = ({ tool, onPracticeComplete = ignore }: { tool: string; onPracticeComplete?: (minutes: number) => void }) => (
  <GlassCard label={tool} className="stack-lg">
    <h2 className="t-headline">{tool}</h2>
    {renderTool(tool, onPracticeComplete)}
  </GlassCard>
);
