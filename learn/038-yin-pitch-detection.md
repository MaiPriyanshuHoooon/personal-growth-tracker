# 038 YIN pitch detection: how the tuner hears a note

⭐ Key: **A plucked string repeats its waveform every period. Slide the signal against a copy of itself; the first lag where the two line up (difference ≈ 0) is the period, and `sampleRate / lag` is the pitch. YIN normalises that difference so one threshold works for loud and quiet notes, then a parabola between samples gets sub-sample accuracy (well inside ±5 cents).**

## What it is
- **Difference function** `d(τ) = Σ (x[i] − x[i+τ])²`: zero when the signal shifted by τ looks the same.
- **Cumulative mean normalised difference** `d'(τ) = d(τ) · τ / Σ_{j≤τ} d(j)`: ≈ 1 for noise, dips towards 0 at the period. That makes one threshold (0.15) work at any volume.
- **First dip wins**: take the first τ where `d'` drops under the threshold, then walk down to its local minimum. Taking the *first* dip (not the global minimum) avoids octave errors at 2τ, 3τ.
- **Parabolic interpolation**: fit a parabola through `d'(τ−1), d'(τ), d'(τ+1)`; the vertex is the true period between samples. At 48 kHz an E4 period is ~146 samples, so a whole-sample error would be ~12 cents. The parabola fixes that.
- **Cents**: `1200 · log2(hz / target)`. 100 cents = one semitone. ±5 cents is the acceptance bar.

## Why we use it here
- Autocorrelation alone peaks at harmonics; guitars are harmonic-rich. YIN's normalised first-dip rule is the standard fix, needs no FFT, and is ~40 lines with no dependency (₹0, no network).
- Silence (RMS < 0.01) and noise (no dip under the threshold) both return `null`, so the UI says "Play a string" instead of jittering.

## Diagram
```mermaid
flowchart LR
  M[mic] --> A[AnalyserNode<br/>getFloatTimeDomainData] --> R{RMS ≥ 0.01?}
  R -->|no| N[null]
  R -->|yes| D["d'(τ) for 60–1200 Hz lags"] --> T{first dip < 0.15?}
  T -->|no| N
  T -->|yes| P[parabola → lag'] --> H["hz = sampleRate / lag'"] --> C[nearest note + cents]
```

## Where it lives in this repo
- [`apps/web/src/guitar/pitch.ts`](../apps/web/src/guitar/pitch.ts): `detectPitch`, `nearestNote`, `centsBetween`, `standardTuning`.
- [`apps/web/src/guitar/pitch.test.ts`](../apps/web/src/guitar/pitch.test.ts): all six strings × 44.1/48 kHz × sine and sine + harmonics, within ±5 cents; silence, quiet and seeded white noise → `null`.
- [`apps/web/src/guitar/Tuner.tsx`](../apps/web/src/guitar/Tuner.tsx): rAF loop reading the analyser.

## Self-quiz
1. Why take the *first* dip under the threshold rather than the deepest one?
2. What does the parabola buy you at high notes?

<details><summary>Answers</summary>

1. The signal also lines up at 2τ, 3τ…; the deepest dip can land there and report an octave too low.
2. Short periods mean a one-sample error is many cents; the vertex between samples brings it under a cent.
</details>
