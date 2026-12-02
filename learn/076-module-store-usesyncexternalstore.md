# 076 · State that outlives a component: module store + `useSyncExternalStore`

**One line:** keep the stopwatch and metronome in a plain module object, and let components only *subscribe* to it.

## Problem
`useState` lives inside the component. Leave Studio → component unmounts → timer and metronome die.

## Pattern (`guitar/practiceStore.ts`)
```ts
let state = { startedAt: null as number | null, banked: 0 };
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
const subscribe = (l: () => void) => (listeners.add(l), () => listeners.delete(l));

export const start = () => { state = { ...state, startedAt: Date.now() }; emit(); };

export const usePractice = () => useSyncExternalStore(subscribe, () => state);
```
- Elapsed time = `banked + (now - startedAt)`: correct after any absence, no ticking needed while hidden.
- The `AudioContext` scheduler lives in the module too, so clicks keep going after unmount.
- Snapshot must be a new object on change and the same object otherwise (React compares by reference).

```mermaid
flowchart LR
  S[practiceStore module] -- subscribe --> T[PracticeTimer]
  S -- subscribe --> M[Metronome]
  T -- start/stop --> S
  M -- start/stop --> S
```
