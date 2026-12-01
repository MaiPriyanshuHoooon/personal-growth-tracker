import { useEffect, useRef, useState } from "react";
import { Button } from "../components/Button";
import { centsBetween, detectPitch, nearestNote, standardTuning } from "./pitch";

const IN_TUNE_CENTS = 5;
const NEEDLE_RANGE_CENTS = 50;
const DENIED =
  "Microphone access is blocked. Allow the microphone for this site in your browser's site settings (the icon beside the address), then press Start tuner again.";
const UNSUPPORTED = "This browser doesn't support microphone input. Try a current version of Chrome, Safari or Firefox.";

type Reading = { label: string; cents: number };

const read = (hz: number | null, stringNumber: number | null): Reading | null => {
  if (hz === null) return null;
  const target = standardTuning.find((s) => s.string === stringNumber);
  if (target) return { label: `${target.name}${target.octave}`, cents: Math.round(centsBetween(hz, target.hz)) || 0 };
  const note = nearestNote(hz);
  return { label: `${note.name}${note.octave}`, cents: Math.round(note.cents) || 0 };
};

const statusOf = (reading: Reading | null) => {
  if (reading === null) return "Play a string";
  if (Math.abs(reading.cents) <= IN_TUNE_CENTS) return "In tune";
  return `${Math.abs(reading.cents)} cents ${reading.cents > 0 ? "sharp" : "flat"}`;
};

export const Tuner = () => {
  const [running, setRunning] = useState(false);
  const [error, setError] = useState("");
  const [stringNumber, setStringNumber] = useState<number | null>(null);
  const [reading, setReading] = useState<Reading | null>(null);
  const stringRef = useRef(stringNumber);
  const release = useRef<(() => void) | null>(null);
  const mounted = useRef(true);

  useEffect(() => {
    stringRef.current = stringNumber;
  }, [stringNumber]);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      release.current?.();
      release.current = null;
    };
  }, []);

  const stop = () => {
    release.current?.();
    release.current = null;
    setRunning(false);
    setReading(null);
  };

  const start = async () => {
    setError("");
    if (!navigator.mediaDevices?.getUserMedia) {
      setError(UNSUPPORTED);
      return;
    }
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
      });
    } catch {
      setError(DENIED);
      return;
    }
    if (!mounted.current) {
      stream.getTracks().forEach((track) => track.stop());
      return;
    }
    const context = new AudioContext();
    const analyser = context.createAnalyser();
    analyser.fftSize = 2048;
    context.createMediaStreamSource(stream).connect(analyser);
    const samples = new Float32Array(analyser.fftSize);
    let frame = 0;
    const listen = () => {
      analyser.getFloatTimeDomainData(samples);
      const next = read(detectPitch(samples, context.sampleRate), stringRef.current);
      setReading((previous) => (previous?.label === next?.label && previous?.cents === next?.cents ? previous : next));
      frame = requestAnimationFrame(listen);
    };
    frame = requestAnimationFrame(listen);
    release.current = () => {
      cancelAnimationFrame(frame);
      stream.getTracks().forEach((track) => track.stop());
      void context.close();
    };
    setRunning(true);
  };

  const needleCents = Math.max(-NEEDLE_RANGE_CENTS, Math.min(NEEDLE_RANGE_CENTS, reading?.cents ?? 0));
  const status = statusOf(reading);

  return (
    <div className="stack-lg">
      <div role="radiogroup" aria-label="String" className="seg tuner-strings">
        <label className="seg-opt tuner-string">
          <input type="radio" name="tuner-string" className="sr-only" checked={stringNumber === null} onChange={() => setStringNumber(null)} />
          <span>Auto</span>
        </label>
        {standardTuning.map((s) => (
          <label key={s.string} className="seg-opt tuner-string">
            <input
              type="radio"
              name="tuner-string"
              className="sr-only"
              aria-label={`string ${s.string} · ${s.name}${s.octave}`}
              checked={stringNumber === s.string}
              onChange={() => setStringNumber(s.string)}
            />
            <span aria-hidden="true" className="t-caption c-3">{s.string}</span>
            <span aria-hidden="true">{s.string === 1 ? s.name.toLowerCase() : s.name}</span>
          </label>
        ))}
      </div>

      {running && (
        <div className={`tuner-readout ${status === "In tune" ? "is-in-tune" : ""}`}>
          <p className="tuner-note t-display num">{reading?.label ?? "–"}</p>
          <div
            role="meter"
            aria-label="Tuning offset in cents"
            aria-valuemin={-NEEDLE_RANGE_CENTS}
            aria-valuemax={NEEDLE_RANGE_CENTS}
            aria-valuenow={needleCents}
            aria-valuetext={status}
            className="tuner-dial"
          >
            <span aria-hidden="true" className="tuner-centre" />
            <span aria-hidden="true" className="tuner-needle" style={{ transform: `rotate(${(needleCents * 9) / 10}deg)` }} />
          </div>
          <p role="status" className="tuner-status t-headline">
            {status}
          </p>
        </div>
      )}

      {error && (
        <p role="alert" className="field-error t-subhead">
          {error}
        </p>
      )}

      <Button className="btn-block" onClick={running ? stop : () => void start()}>
        {running ? "Stop tuner" : "Start tuner"}
      </Button>
    </div>
  );
};
