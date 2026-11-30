import { useState } from "react";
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

export const GuitarPage = ({ onPracticeComplete = () => undefined }: { onPracticeComplete?: (minutes: number) => void }) => (
  <>
    <header className="page-head span-2">
      <h2 className="t-title1">Guitar</h2>
    </header>
    <GlassCard label="Tuner" className="span-2 stack-lg">
      <h3 className="t-headline">Tuner</h3>
      <Tuner />
    </GlassCard>
    <GlassCard label="Metronome" className="stack-lg">
      <h3 className="t-headline">Metronome</h3>
      <Metronome />
    </GlassCard>
    <GlassCard label="Practice timer" className="stack-lg">
      <h3 className="t-headline">Practice timer</h3>
      <LoggedPractice onComplete={onPracticeComplete} />
    </GlassCard>
    <GlassCard label="Exercises" className="stack-lg">
      <h3 className="t-headline">Exercises</h3>
      <ExercisesCard />
    </GlassCard>
    <GlassCard label="Repertoire" className="stack-lg">
      <h3 className="t-headline">Repertoire</h3>
      <RepertoireCard />
    </GlassCard>
    <GlassCard label="Tab viewer" className="span-2 stack-lg">
      <h3 className="t-headline">Tab viewer</h3>
      <TabViewer />
    </GlassCard>
    <GlassCard label="Guitar coach" className="span-2 stack-lg">
      <h3 className="t-headline">Guitar coach</h3>
      <CoachCard agent="guitar_coach" />
    </GlassCard>
  </>
);
