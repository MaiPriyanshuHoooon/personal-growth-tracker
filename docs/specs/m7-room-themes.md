# Room themes (ForenSight look, our palette)

Priyanshu, 1 Dec 2026: the current look (neutral canvas, only the accent changes) is too plain. He wants ForenSight's Spruce and Ember "rooms", where canvas, fills, hairlines, materials, cards and ambient light are all tinted, plus a violet and a reddish room, a graphite dark and an off-white Case File light.

## Settings
Appearance → **Theme**, one choice of 7:

| Theme | `data-mode` | `data-room` | Accent picker |
|---|---|---|---|
| System | removed (OS decides Graphite or Case File) | removed | shown |
| Graphite | `dark` | removed | shown |
| Case File | `light` | removed | shown |
| Spruce | `dark` | `spruce` | hidden (room tint) |
| Ember | `dark` | `ember` | hidden |
| Violet | `dark` | `violet` | hidden |
| Crimson | `dark` | `crimson` | hidden |

- Default theme: **Violet**. Default accent stays `spruce` (used only by System, Graphite and Case File).
- Storage key `pgt-theme` becomes `{ look, accent, scene, motion }`. Old saved `mode` migrates: `light` → `casefile`, `dark` → `graphite`, `system` → `system`. Unknown values fall back to defaults.
- The inline pre-paint script in `apps/web/index.html` mirrors `applyTheme` (same allow-lists, same migration). Its CSP hash in `vercel.json` changes with it (`deploy.test.ts` guards this; `scripts/csp-hash.mjs` prints it).
- Scene, Motion and Accent controls stay as they are; Mode is replaced by Theme.

## Tokens (`packages/design-tokens`)
- `modes.light` becomes **Case File** (ForenSight `theme-paper.css` recipe): canvas `#f2efe8`, raised `#e9e5dc`, ink labels `rgba(20, 22, 28, …)`, warm fills/hairlines `rgba(40, 36, 28, …)`, edge light white, warm shadows `rgba(60, 48, 25, …)`, cards `linear-gradient(180deg, #fffdf9, #fcfaf4)`, materials `mat-chrome rgba(231, 226, 215, .9)`, `mat-toolbar rgba(242, 239, 232, .75)`, `mat-sheet rgba(255, 253, 248, .98)`, `mat-pop rgba(255, 254, 251, .97)`. No pure `#ffffff` canvas or card.
- `modes.dark` stays **Graphite** (`#1c1c1e`).
- New `rooms` export: `spruce`, `ember`, `violet`, `crimson`. Each has base overrides (`canvas`, `raised`, `label1..4`, `fill1..3`, `hairline`, `hairlineStrong`, `edgeLight`, `matChrome`, `matToolbar`, `matSheet`, `matPop`, `cardBg`) and a full dark tint set from the existing `tintSet("dark", from, to, tint, tintStrong, onTint)`.
  - Labels for every room (ForenSight shared dark base): `rgba(246, 248, 252, .95)`, `rgba(224, 230, 242, .70)`, `rgba(212, 220, 236, .66)`, `rgba(212, 220, 236, .32)`.
  - Spruce and Ember: ForenSight `theme-more.css` values exactly (canvas `#03100c`/`#0d0806`, etc.). Spruce tint `#5ad8cc`/`#8de8df`, onTint `#03100c`, glow `#1ebe96`→`#14788c`. Ember tint ivory `#f3dcc4`/`#fff0e0`, onTint `#2a1508`, glow `#dc6428`→`#a03c28`.
  - Violet (hacker room): canvas `#0b0a18`, raised `#13112a`, fills/hairlines on `rgba(200, 180, 255, …)` at Spruce's alphas, mats `rgba(18, 14, 38, .86)`/`rgba(11, 10, 24, .6)`/`rgba(24, 20, 48, .98)`/`rgba(36, 30, 70, .95)`, card `linear-gradient(180deg, rgba(200, 180, 255, .055), rgba(200, 180, 255, .025))`. Tint `#a98bff`/`#c9b8ff`, onTint `#120b26`, glow `#7b5cff`→`#bf5af2`.
  - Crimson: canvas `#110608`, raised `#1a0b0e`, fills/hairlines on `rgba(255, 190, 200, …)`, mats `rgba(28, 11, 15, .86)`/`rgba(17, 6, 8, .6)`/`rgba(34, 14, 19, .98)`/`rgba(50, 22, 29, .95)`, card `linear-gradient(180deg, rgba(255, 190, 200, .05), rgba(255, 190, 200, .022))`. Tint rose `#ff8a9a`/`#ffb3bd` (not status red), onTint `#2a0a10`, glow `#e0283c`→`#8c1e3c`.
- `toCss()` emits `:root[data-mode][data-accent][data-room="<room>"] { …room base… …room tint… }` so a room beats any accent block. Rooms use the dark status and scene colours (they are always `data-mode="dark"`).
- Swatches: `--swatch-room-<room>` gradient (`from`→`to`) and `--swatch-graphite`, `--swatch-casefile` for the picker.

## Contrast (extend the existing table-driven tests)
- label1 and label2 ≥ 4.5:1 on canvas and on the composited card for Case File and every room.
- Room `onTint` on `tint` ≥ 4.5:1; `tint` on canvas ≥ 3:1.
- Status colours ≥ 3:1 on each room canvas.

## Acceptance
- Settings shows Theme with 7 options and swatches; picking a room hides Accent; reload keeps the choice with no flash (pre-paint script).
- Every component keeps reading tokens only (no raw colours).
