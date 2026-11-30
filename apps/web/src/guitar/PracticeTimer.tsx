import { useEffect, useState } from "react";
import { Button } from "../components/Button";

const TICK_MS = 250;

const formatClock = (ms: number) => {
  const seconds = Math.floor(ms / 1000);
  return `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
};

export const PracticeTimer = ({ onComplete }: { onComplete: (minutes: number) => void }) => {
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [banked, setBanked] = useState(0);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (startedAt === null) return;
    const interval = window.setInterval(() => setNow(Date.now()), TICK_MS);
    return () => window.clearInterval(interval);
  }, [startedAt]);

  const elapsedAt = (time: number) => banked + (startedAt === null ? 0 : time - startedAt);
  const idle = startedAt === null && banked === 0;

  const start = () => {
    const time = Date.now();
    setNow(time);
    setStartedAt(time);
  };

  const pause = () => {
    setBanked(elapsedAt(Date.now()));
    setStartedAt(null);
  };

  const reset = () => {
    setBanked(0);
    setStartedAt(null);
  };

  const stop = () => {
    const minutes = Math.round(elapsedAt(Date.now()) / 60000);
    reset();
    if (minutes > 0) onComplete(minutes);
  };

  return (
    <div className="stack-lg">
      <p role="timer" aria-label="Practice time" className="practice-clock t-display num">
        {formatClock(elapsedAt(now))}
      </p>
      <div className="metronome-row">
        <Button onClick={startedAt === null ? start : pause}>{startedAt !== null ? "Pause" : banked > 0 ? "Resume" : "Start"}</Button>
        <Button className="btn-quiet" disabled={idle} onClick={stop}>
          Stop
        </Button>
        <Button className="btn-quiet" disabled={idle} onClick={reset}>
          Reset
        </Button>
      </div>
    </div>
  );
};
