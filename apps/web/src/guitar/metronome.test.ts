import { describe, expect, it } from "vitest";
import { beatTimes, clampTempo, tapTempo } from "./metronome";

describe("clampTempo", () => {
  it.each([
    [120, 120],
    [30, 30],
    [300, 300],
    [29, 30],
    [0, 30],
    [-10, 30],
    [301, 300],
    [1000, 300],
    [120.4, 120],
    [120.6, 121],
    [Number.NaN, 30],
  ])("%f → %i", (input, expected) => {
    expect(clampTempo(input)).toBe(expected);
  });
});

describe("beatTimes", () => {
  it.each([
    ["60 bpm 4/4 over 4 s", 60, 4, 0, 4, 0, [0, 1, 2, 3], [true, false, false, false]],
    ["120 bpm 3/4 over 2 s", 120, 3, 0, 2, 0, [0, 0.5, 1, 1.5], [true, false, false, true]],
    ["offset start", 60, 2, 10, 13, 0, [10, 11, 12], [true, false, true]],
    ["until is exclusive", 60, 4, 0, 2, 0, [0, 1], [true, false]],
    ["resumes from a beat index", 60, 4, 0, 6, 3, [3, 4, 5], [false, true, false]],
    ["tempo below 30 clamps", 10, 4, 0, 4, 0, [0, 2], [true, false]],
    ["tempo above 300 clamps", 600, 4, 0, 1, 0, [0, 0.2, 0.4, 0.6, 0.8], [true, false, false, false, true]],
    ["empty window", 60, 4, 5, 5, 0, [], []],
  ])("%s", (_label, bpm, beatsPerBar, start, until, fromBeat, times, accents) => {
    const beats = beatTimes(bpm, beatsPerBar, start, until, fromBeat);
    expect(beats.map((b) => b.time)).toEqual(times.map((t) => expect.closeTo(t, 9)));
    expect(beats.map((b) => b.accent)).toEqual(accents);
  });

  it("numbers beats within the bar and keeps a running index", () => {
    expect(beatTimes(120, 3, 0, 2.5).map(({ index, beat }) => [index, beat])).toEqual([
      [0, 0],
      [1, 1],
      [2, 2],
      [3, 0],
      [4, 1],
    ]);
  });
});

describe("tapTempo", () => {
  it.each([
    ["no taps", [], null],
    ["one tap", [1000], null],
    ["two taps 500 ms apart", [0, 500], 120],
    ["four taps 1 s apart", [0, 1000, 2000, 3000], 60],
    ["uses only the last four taps", [0, 2000, 2500, 3000, 3500], 120],
    ["averages uneven taps", [0, 400, 1000, 1500], 120],
    ["clamps fast taps", [0, 100, 200, 300], 300],
    ["clamps slow taps", [0, 3000], 30],
  ])("%s → %s", (_label, taps, bpm) => {
    expect(tapTempo(taps)).toBe(bpm);
  });
});
