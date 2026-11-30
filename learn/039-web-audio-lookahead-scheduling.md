# 039 Web Audio lookahead scheduling: a metronome that doesn't drift

⭐ Key: **`setTimeout` is late by 4–50 ms whenever the main thread is busy, so never play a click from a timer. A timer only *books* clicks: every 25 ms it schedules every beat in the next 100 ms on the audio clock (`AudioContext.currentTime`), which is sample-accurate.**

## What it is
- **Two clocks**: the JS timer (cheap, jittery) and the audio clock (precise, but you can only say "start at time t").
- **Lookahead loop**: `setInterval(schedule, 25)`; `schedule` asks `beatTimes(bpm, beatsPerBar, origin, now + 0.1, nextBeat)` for the beats due in the window and calls `oscillator.start(t)` for each. The 100 ms window is longer than any likely timer delay, so no beat is missed.
- **Beat grid**: beat *n* is at `origin + n · 60 / bpm`, counted by index (not by adding floats), so there's no cumulative drift. A tempo change re-origins the grid at the next unbooked beat.
- **Click sound**: a short oscillator (1500 Hz accent on beat 1, 1000 Hz otherwise) through a gain envelope: `setValueAtTime(0.0001)` → `exponentialRamp` up in 2 ms → down by 50 ms. The ramps stop the pop a square on/off would make (exponential ramps can't target 0, hence 0.0001).
- **Visuals follow audio**: each booked beat also sets a `setTimeout` for `(t − currentTime)` to light its dot. A few ms of visual lag is invisible; audio lag is not.

## Diagram
```mermaid
sequenceDiagram
  participant T as setInterval 25 ms
  participant S as schedule()
  participant A as Audio clock
  loop every tick
    T->>S: tick
    S->>S: beatTimes(..., now + 0.1, nextBeat)
    S->>A: osc.start(t) for each beat in window
    S->>S: setTimeout(light dot, t − now)
  end
```

## Where it lives in this repo
- [`apps/web/src/guitar/tempo.ts`](../apps/web/src/guitar/tempo.ts): `beatTimes`, `clampTempo` (30–300), `tapTempo` (average of last 4 taps).
- [`apps/web/src/guitar/Metronome.tsx`](../apps/web/src/guitar/Metronome.tsx): the loop, envelope, beat dots.
- Tests: [`tempo.test.ts`](../apps/web/src/guitar/tempo.test.ts) tables; [`Metronome.test.tsx`](../apps/web/src/guitar/Metronome.test.tsx) advances a fake audio clock and checks click times and accent frequencies.

## Self-quiz
1. Why compute beat times from an index instead of `next += interval`?
2. What goes wrong if the lookahead window is shorter than the timer's worst delay?

<details><summary>Answers</summary>

1. Repeated float addition accumulates error; `origin + n · interval` is exact per beat.
2. A beat's time passes before any tick books it, so it's skipped or played late.
</details>
