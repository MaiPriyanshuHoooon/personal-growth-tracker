# E024 · `Element type is invalid … got: undefined` from `./Metronome`

⭐ Key: **macOS's default filesystem ignores case, so `metronome.ts` and `Metronome.tsx` in one folder collide: `import { Metronome } from "./Metronome"` resolved to the pure `metronome.ts`, which has no `Metronome` export. Never give a module and a component the same name in different case.**

## Symptom
`npx vitest run apps/web/src/guitar/metronome.test.ts` during M4 ran the component tests too, and every one failed with:
```text
Error: Element type is invalid: expected a string (for built-in components) or a class/function (for composite components) but got: undefined. You likely forgot to export your component from the file it's defined in, or you might have mixed up default and named imports.
```

## Root cause
- APFS (macOS default) is case-insensitive but case-preserving. `./Metronome` and `./metronome` name the same lookup, and the resolver picked `metronome.ts` (`.ts` before `.tsx`).
- The test-path filter matched both `metronome.test.ts` and `Metronome.test.tsx` for the same reason.
- On Linux CI (case-sensitive) it would have worked, so the bug hides on one OS and shows on the other.

```mermaid
flowchart LR
  I["import './Metronome'"] --> R{filesystem}
  R -->|Linux, case-sensitive| C[Metronome.tsx ✓]
  R -->|macOS, case-insensitive| P["metronome.ts ✗<br/>no Metronome export"]
```

## Fix
Renamed the pure scheduling module to `tempo.ts` (and its test to `tempo.test.ts`); `Metronome.tsx` imports `./tempo`.

## How to spot it next time
- "got: undefined" for a component you *did* export → check `ls` for a same-name file in another case.
- Name pure logic after what it computes (`tempo`, `pitch`), components after what they show (`Metronome`, `Tuner`).

## Guarding test
- [`apps/web/src/guitar/Metronome.test.tsx`](../../apps/web/src/guitar/Metronome.test.tsx) renders `<Metronome />`; reintroducing a `metronome.ts` next to it makes every case fail on macOS again.
