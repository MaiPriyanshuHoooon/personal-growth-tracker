# E041 · `bubblePop.ts` and `BubblePop.tsx` in one folder

⭐ Key: **macOS disks are case-insensitive, so `import "./BubblePop"` resolved to `bubblePop.ts` (rules) instead of `BubblePop.tsx` (component).**

- Symptom: `TS1149: File name '.../bubblePop.ts' differs from already included file name '.../BubblePop.ts' only in casing` and `'"./BubblePop"' has no exported member named 'BubblePop'`. Vitest: `Element type is invalid ... got: undefined`.
- Fix: rename the rules to `bubbleRules.ts`.
- Spot it next time: never keep two files in one folder whose names differ only by case. Linux CI would pass while macOS fails (or the other way round).
- Guard: `npm run typecheck` (TS1149) and `src/game/bubbleRules.test.ts`.
