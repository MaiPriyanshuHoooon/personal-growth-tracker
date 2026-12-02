import { useEffect, useState } from "react";
import { Button } from "../components/Button";
import { elapsedMs, pauseTimer, resetTimer, startTimer, stopTimer, usePractice } from "./practiceStore";

const TICK_MS = 250;

const formatClock = (ms: number) => {
  const seconds = Math.floor(ms / 1000);
  return `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
};

export const PracticeTimer = ({ onComplete }: { onComplete: (minutes: number) => void }) => {
  const { startedAt, banked } = usePractice();
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (startedAt === null) return;
    setNow(Date.now());
    const interval = window.setInterval(() => setNow(Date.now()), TICK_MS);
    return () => window.clearInterval(interval);
  }, [startedAt]);

  const idle = startedAt === null && banked === 0;

  const stop = () => {
    const minutes = stopTimer();
    if (minutes > 0) onComplete(minutes);
  };

  return (
    <div className="stack-lg">
      <p role="timer" aria-label="Practice time" className="practice-clock t-display num">
        {formatClock(startedAt === null ? banked : elapsedMs(now))}
      </p>
      <div className="metronome-row">
        <Button onClick={startedAt === null ? startTimer : pauseTimer}>{startedAt !== null ? "Pause" : banked > 0 ? "Resume" : "Start"}</Button>
        <Button className="btn-quiet" disabled={idle} onClick={stop}>
          Stop
        </Button>
        <Button className="btn-quiet" disabled={idle} onClick={resetTimer}>
          Reset
        </Button>
      </div>
    </div>
  );
};
