import { describe, expect, it } from "vitest";
import { centsBetween, detectPitch, nearestNote, standardTuning } from "./pitch";

const FRAME = 4096;

const synth = (hz: number, sampleRate: number, harmonics: number[] = [1]) => {
  const samples = new Float32Array(FRAME);
  for (let i = 0; i < FRAME; i++) {
    samples[i] = harmonics.reduce((sum, amp, k) => sum + amp * Math.sin((2 * Math.PI * hz * (k + 1) * i) / sampleRate + k), 0) * 0.4;
  }
  return samples;
};

const seededNoise = (seed: number) => {
  let state = seed;
  return Float32Array.from({ length: FRAME }, () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return (state / 4294967296 - 0.5) * 0.8;
  });
};

const strings = [
  ["E2", 82.41],
  ["A2", 110],
  ["D3", 146.83],
  ["G3", 196],
  ["B3", 246.94],
  ["E4", 329.63],
] as const;
const rates = [44100, 48000];
const timbres = [
  ["sine", [1]],
  ["sine + harmonics", [1, 0.6, 0.35, 0.2]],
] as const;

const cases = strings.flatMap(([name, hz]) =>
  rates.flatMap((rate) => timbres.map(([timbre, harmonics]) => [name, hz, rate, timbre, harmonics] as const)),
);

describe("detectPitch", () => {
  it.each(cases)("%s (%f Hz) at %i Hz, %s, is within ±5 cents", (_name, hz, rate, _timbre, harmonics) => {
    const detected = detectPitch(synth(hz, rate, [...harmonics]), rate);
    expect(detected).not.toBeNull();
    expect(Math.abs(centsBetween(detected!, hz))).toBeLessThanOrEqual(5);
  });

  it.each([
    ["silence", new Float32Array(FRAME)],
    ["very quiet sine", synth(110, 48000).map((s) => s * 0.001)],
    ["white noise", seededNoise(7)],
    ["other white noise", seededNoise(12345)],
  ])("returns null for %s", (_label, samples) => {
    expect(detectPitch(samples, 48000)).toBeNull();
  });
});

describe("nearestNote", () => {
  it.each([
    [440, 440, "A", 4, 0, 440],
    [82.41, 440, "E", 2, 0, 82.41],
    [261.63, 440, "C", 4, 0, 261.63],
    [277.18, 440, "C#", 4, 0, 277.18],
    [446, 440, "A", 4, 23, 440],
    [434, 440, "A", 4, -24, 440],
    [432, 432, "A", 4, 0, 432],
    [455, 440, "A#", 4, -42, 466.16],
  ])("%f Hz with A4=%i is %s%i at %i cents (target %f)", (hz, a4, name, octave, cents, targetHz) => {
    const note = nearestNote(hz, a4);
    expect(note.name).toBe(name);
    expect(note.octave).toBe(octave);
    expect(note.cents).toBeCloseTo(cents, 0);
    expect(note.targetHz).toBeCloseTo(targetHz, 1);
  });

  it("defaults A4 to 440", () => {
    expect(nearestNote(440)).toMatchObject({ name: "A", octave: 4 });
  });
});

describe("centsBetween", () => {
  it.each([
    [440, 440, 0],
    [880, 440, 1200],
    [220, 440, -1200],
    [466.16, 440, 100],
    [415.3, 440, -100],
  ])("%f Hz vs %f Hz is %i cents", (hz, reference, cents) => {
    expect(centsBetween(hz, reference)).toBeCloseTo(cents, 0);
  });
});

describe("standardTuning", () => {
  it.each(strings.map(([label, hz], index) => [6 - index, label, hz] as const))("string %i is %s at %f Hz", (string, label, hz) => {
    const entry = standardTuning.find((s) => s.string === string);
    expect(entry && `${entry.name}${entry.octave}`).toBe(label);
    expect(entry?.hz).toBeCloseTo(hz, 1);
  });
});
