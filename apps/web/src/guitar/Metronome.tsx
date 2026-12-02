import { useRef, useState } from "react";
import { Button } from "../components/Button";
import { MAX_BPM, MIN_BPM, clampTempo, tapTempo } from "./tempo";
import { setBeatsPerBar, setBpm, startMetronome, stopMetronome, usePractice } from "./practiceStore";

const TAP_RESET_MS = 2000;
const BAR_LENGTHS = [2, 3, 4, 5, 6, 7];

export const Metronome = () => {
  const { bpm, beatsPerBar, running, activeBeat } = usePractice();
  const [draft, setDraft] = useState(String(bpm));
  const taps = useRef<number[]>([]);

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
            onChange={(event) => setBeatsPerBar(Number(event.target.value))}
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
        <Button onClick={running ? stopMetronome : startMetronome}>{running ? "Stop metronome" : "Start metronome"}</Button>
        <Button className="btn-quiet" onClick={tap}>
          Tap tempo
        </Button>
      </div>
    </div>
  );
};
