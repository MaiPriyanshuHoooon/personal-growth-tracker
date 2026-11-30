import { GlassCard } from "../components/GlassCard";
import { Metronome } from "./Metronome";
import { PracticeTimer } from "./PracticeTimer";
import { Tuner } from "./Tuner";
import "./guitar.css";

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
      <PracticeTimer onComplete={onPracticeComplete} />
    </GlassCard>
  </>
);
