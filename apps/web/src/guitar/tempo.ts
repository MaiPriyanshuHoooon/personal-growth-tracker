export const MIN_BPM = 30;
export const MAX_BPM = 300;

export type Beat = { index: number; beat: number; time: number; accent: boolean };

export const clampTempo = (bpm: number) => (Number.isNaN(bpm) ? MIN_BPM : Math.min(MAX_BPM, Math.max(MIN_BPM, Math.round(bpm))));

export const beatTimes = (bpm: number, beatsPerBar: number, startTime: number, until: number, fromBeat = 0): Beat[] => {
  const interval = 60 / clampTempo(bpm);
  const beats: Beat[] = [];
  for (let index = fromBeat; startTime + index * interval < until; index++) {
    const beat = index % beatsPerBar;
    beats.push({ index, beat, time: startTime + index * interval, accent: beat === 0 });
  }
  return beats;
};

export const tapTempo = (taps: number[]) => {
  const recent = taps.slice(-4);
  if (recent.length < 2) return null;
  const averageMs = (recent.at(-1)! - recent[0]!) / (recent.length - 1);
  return clampTempo(60000 / averageMs);
};
