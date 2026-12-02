import { useSyncExternalStore } from "react";
import { clampTempo, beatTimes, type Beat } from "./tempo";

const LOOKAHEAD_S = 0.1;
const TICK_MS = 25;
const START_DELAY_S = 0.05;

type PracticeState = {
  startedAt: number | null;
  banked: number;
  bpm: number;
  beatsPerBar: number;
  running: boolean;
  activeBeat: number | null;
};

const initial: PracticeState = { startedAt: null, banked: 0, bpm: 120, beatsPerBar: 4, running: false, activeBeat: null };

let state = initial;
let release: (() => void) | null = null;
const listeners = new Set<() => void>();

const update = (patch: Partial<PracticeState>) => {
  state = { ...state, ...patch };
  listeners.forEach((listener) => listener());
};

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

export const usePractice = () => useSyncExternalStore(subscribe, () => state);

export const elapsedMs = (at: number) => state.banked + (state.startedAt === null ? 0 : at - state.startedAt);

export const startTimer = () => state.startedAt === null && update({ startedAt: Date.now() });

export const pauseTimer = () => update({ banked: elapsedMs(Date.now()), startedAt: null });

export const resetTimer = () => update({ banked: 0, startedAt: null });

export const stopTimer = () => {
  const minutes = Math.round(elapsedMs(Date.now()) / 60000);
  resetTimer();
  return minutes;
};

export const setBpm = (bpm: number) => update({ bpm: clampTempo(bpm) });

export const setBeatsPerBar = (beatsPerBar: number) => update({ beatsPerBar, activeBeat: null });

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

export const startMetronome = () => {
  if (state.running) return;
  const context = new AudioContext();
  const timers = new Set<number>();
  let grid = { bpm: state.bpm, beatsPerBar: state.beatsPerBar, origin: context.currentTime + START_DELAY_S, next: 0 };
  const schedule = () => {
    if (state.bpm !== grid.bpm || state.beatsPerBar !== grid.beatsPerBar) {
      grid = { bpm: state.bpm, beatsPerBar: state.beatsPerBar, origin: grid.origin + (grid.next * 60) / grid.bpm, next: 0 };
    }
    grid.next = Math.max(grid.next, Math.ceil(((context.currentTime - grid.origin) * grid.bpm) / 60));
    for (const beat of beatTimes(grid.bpm, grid.beatsPerBar, grid.origin, context.currentTime + LOOKAHEAD_S, grid.next)) {
      click(context, beat);
      const timer = window.setTimeout(() => {
        timers.delete(timer);
        update({ activeBeat: beat.beat });
      }, Math.max(0, (beat.time - context.currentTime) * 1000));
      timers.add(timer);
      grid.next = beat.index + 1;
    }
  };
  schedule();
  const interval = window.setInterval(schedule, TICK_MS);
  release = () => {
    window.clearInterval(interval);
    timers.forEach((timer) => window.clearTimeout(timer));
    void context.close();
  };
  update({ running: true });
};

export const stopMetronome = () => {
  release?.();
  release = null;
  update({ running: false, activeBeat: null });
};

export const resetPractice = () => {
  release?.();
  release = null;
  state = initial;
  listeners.forEach((listener) => listener());
};
