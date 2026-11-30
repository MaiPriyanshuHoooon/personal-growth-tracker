import { useEffect, useRef, useState } from "react";
import { Button } from "../components/Button";
import { MAX_BPM, MIN_BPM, beatTimes, clampTempo, tapTempo, type Beat } from "./tempo";

const LOOKAHEAD_S = 0.1;
const TICK_MS = 25;
const START_DELAY_S = 0.05;
const TAP_RESET_MS = 2000;
const BAR_LENGTHS = [2, 3, 4, 5, 6, 7];

const click = (context: AudioContext, { time, accent }: Beat) => {
  const oscillator = context.createOscillator();
  const envelope = context.createGain();
  oscillator.frequency.value = accent ? 1500 : 1000;
  envelope.gain.setValueAtTime(0.0001, time);
  envelope.gain.exponentialRampToValueAtTime(accent ? 0.8 : 0.5, time + 0.002);
  envelope.gain.exponentialRampToValueAtTime(0.0001, time + 0.05);
  oscillator.connect(envelope).connect(context.destination);
  oscillator.start(time);
  oscillator.stop(time + 0.06);
};

export const Metronome = () => {
  const [bpm, setBpm] = useState(120);
  const [draft, setDraft] = useState("120");
  const [beatsPerBar, setBeatsPerBar] = useState(4);
  const [running, setRunning] = useState(false);
  const [activeBeat, setActiveBeat] = useState<number | null>(null);
  const settings = useRef({ bpm, beatsPerBar });
  const taps = useRef<number[]>([]);
  const release = useRef<(() => void) | null>(null);

  useEffect(() => {
    settings.current = { bpm, beatsPerBar };
  }, [bpm, beatsPerBar]);

  useEffect(
    () => () => {
      release.current?.();
      release.current = null;
    },
    [],
  );

  const applyBpm = (value: number) => {
    const next = clampTempo(value);
    setBpm(next);
    setDraft(String(next));
  };

  const commitDraft = () => (draft.trim() === "" ? setDraft(String(bpm)) : applyBpm(Number(draft)));

  const tap = () => {
    const now = performance.now();
    const last = taps.current.at(-1);
    taps.current = last !== undefined && now - last > TAP_RESET_MS ? [now] : [...taps.current, now].slice(-4);
    const tapped = tapTempo(taps.current);
    if (tapped !== null) applyBpm(tapped);
  };

  const start = () => {
    const context = new AudioContext();
    const timers = new Set<number>();
    let grid = { ...settings.current, origin: context.currentTime + START_DELAY_S, next: 0 };
    const schedule = () => {
      const current = settings.current;
      if (current.bpm !== grid.bpm || current.beatsPerBar !== grid.beatsPerBar) {
        grid = { ...current, origin: grid.origin + (grid.next * 60) / grid.bpm, next: 0 };
      }
      for (const beat of beatTimes(grid.bpm, grid.beatsPerBar, grid.origin, context.currentTime + LOOKAHEAD_S, grid.next)) {
        click(context, beat);
        const timer = window.setTimeout(() => {
          timers.delete(timer);
          setActiveBeat(beat.beat);
        }, Math.max(0, (beat.time - context.currentTime) * 1000));
        timers.add(timer);
        grid.next = beat.index + 1;
      }
    };
    schedule();
    const interval = window.setInterval(schedule, TICK_MS);
    release.current = () => {
      window.clearInterval(interval);
      timers.forEach((timer) => window.clearTimeout(timer));
      void context.close();
    };
    setRunning(true);
  };

  const stop = () => {
    release.current?.();
    release.current = null;
    setRunning(false);
    setActiveBeat(null);
  };

  return (
    <div className="stack-lg">
      <p className="metronome-bpm t-display num" aria-hidden="true">
        {bpm}
      </p>
      <div className="field">
        <label htmlFor="metronome-tempo" className="field-label t-footnote">
          Tempo
        </label>
        <input
          id="metronome-tempo"
          type="range"
          min={MIN_BPM}
          max={MAX_BPM}
          value={bpm}
          aria-valuetext={`${bpm} BPM`}
          onChange={(event) => applyBpm(Number(event.target.value))}
          className="metronome-slider"
        />
      </div>
      <div className="metronome-row">
        <div className="field">
          <label htmlFor="metronome-bpm" className="field-label t-footnote">
            BPM
          </label>
          <input
            id="metronome-bpm"
            type="number"
            inputMode="numeric"
            min={MIN_BPM}
            max={MAX_BPM}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onBlur={commitDraft}
            onKeyDown={(event) => event.key === "Enter" && commitDraft()}
            className="field-control num"
          />
        </div>
        <div className="field">
          <label htmlFor="metronome-beats" className="field-label t-footnote">
            Beats per bar
          </label>
          <select
            id="metronome-beats"
            value={beatsPerBar}
            onChange={(event) => {
              setBeatsPerBar(Number(event.target.value));
              setActiveBeat(null);
            }}
            className="field-control"
          >
            {BAR_LENGTHS.map((length) => (
              <option key={length} value={length}>
                {length}
              </option>
            ))}
          </select>
        </div>
      </div>
      <ol aria-label="Beats" className="beat-dots">
        {Array.from({ length: beatsPerBar }, (_, beat) => (
          <li key={beat} aria-current={activeBeat === beat ? "true" : undefined} className={`beat-dot ${beat === 0 ? "is-accent" : ""}`}>
            <span className="sr-only">Beat {beat + 1}</span>
          </li>
        ))}
      </ol>
      <div className="metronome-row">
        <Button onClick={running ? stop : start}>{running ? "Stop" : "Start"}</Button>
        <Button className="btn-quiet" onClick={tap}>
          Tap tempo
        </Button>
      </div>
    </div>
  );
};
