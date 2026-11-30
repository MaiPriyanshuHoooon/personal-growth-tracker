const MIN_HZ = 60;
const MAX_HZ = 1200;
const DIP_THRESHOLD = 0.15;
const SILENCE_RMS = 0.01;
const NOTE_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"] as const;

export type Note = { name: string; octave: number; cents: number; targetHz: number };

export const centsBetween = (hz: number, referenceHz: number) => 1200 * Math.log2(hz / referenceHz);

const midiToHz = (midi: number, a4 = 440) => a4 * 2 ** ((midi - 69) / 12);

export const nearestNote = (hz: number, a4 = 440): Note => {
  const midi = Math.round(69 + 12 * Math.log2(hz / a4));
  const targetHz = midiToHz(midi, a4);
  return { name: NOTE_NAMES[midi % 12]!, octave: Math.floor(midi / 12) - 1, cents: centsBetween(hz, targetHz), targetHz };
};

export const standardTuning = [
  [6, 40],
  [5, 45],
  [4, 50],
  [3, 55],
  [2, 59],
  [1, 64],
].map(([string, midi]) => ({
  string: string!,
  name: NOTE_NAMES[midi! % 12]!,
  octave: Math.floor(midi! / 12) - 1,
  hz: midiToHz(midi!),
}));

export type GuitarString = (typeof standardTuning)[number];

const rms = (samples: Float32Array) => Math.sqrt(samples.reduce((sum, s) => sum + s * s, 0) / samples.length);

export const detectPitch = (samples: Float32Array, sampleRate: number): number | null => {
  if (rms(samples) < SILENCE_RMS) return null;
  const minLag = Math.floor(sampleRate / MAX_HZ);
  const maxLag = Math.min(Math.ceil(sampleRate / MIN_HZ), Math.floor(samples.length / 2));
  const window = samples.length - maxLag;
  const normalized = new Float64Array(maxLag + 2).fill(1);
  let runningSum = 0;
  for (let lag = 1; lag <= maxLag + 1 && lag + window <= samples.length; lag++) {
    let difference = 0;
    for (let i = 0; i < window; i++) {
      const delta = samples[i]! - samples[i + lag]!;
      difference += delta * delta;
    }
    runningSum += difference;
    normalized[lag] = runningSum === 0 ? 1 : (difference * lag) / runningSum;
  }
  let lag = minLag;
  while (lag < maxLag && normalized[lag]! >= DIP_THRESHOLD) lag++;
  if (lag >= maxLag) return null;
  while (lag + 1 < maxLag && normalized[lag + 1]! < normalized[lag]!) lag++;
  const [before, at, after] = [normalized[lag - 1]!, normalized[lag]!, normalized[lag + 1]!];
  const curvature = before - 2 * at + after;
  const shift = curvature === 0 ? 0 : (before - after) / (2 * curvature);
  return sampleRate / (lag + shift);
};
