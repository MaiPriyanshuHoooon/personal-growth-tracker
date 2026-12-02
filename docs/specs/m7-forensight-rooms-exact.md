# Rooms: exact ForenSight values

Priyanshu, 2 Dec 2026: "I want that exact same theme as the ForenSight reports." Values below were read from the ForenSight report CSS (`gallery-new/linux.html`, 23 Nov 2026). Hex with alpha is written as `#rrggbbaa`; keep it in that form in tokens (no re-derived alphas).

## Shared by every dark room (ForenSight `:is([data-theme=…])` block)
- label1 `#f6f8fcf2`, label2 `#e0e6f2b3`, label3 `#d4dceca8`, label4 `#d4dcec52`
- status in rooms: good `#30d158`, warn `#eee617`, risk `#ff6f1c`, bad `#ff453a`
- shadowCard `0 1px 0 #ffffff0a inset, 0 12px 32px -16px #0009`
- shadowSheet `0 1px 0 var(--edge-light) inset, 0 40px 90px -24px #000000bf, 0 12px 28px -12px #00000080`
- shadowPop `0 1px 0 #ffffff1f inset, 0 18px 40px -12px #000000b3`
- ambient = exactly two radial gradients: `radial-gradient(900px 640px at 18% -8%, <glowA>, #0000 70%), radial-gradient(800px 700px at 100% 108%, <glowB>, #0000 70%)` (no third gradient)

## Spruce (exact)
canvas `#03100c`, raised `#071a14`, fill1 `#96ffd713`, fill2 `#96ffd70b`, fill3 `#96ffd706`, hairline `#8cf0cd1c`, hairlineStrong `#8cf0cd33`, edgeLight `#b4ffe638`, tint `#5ad8cc`, tintStrong `#8de8df`, tintFill `#5ad8cc2b`, tintRing `#5ad8cc8c`, tintFillWeak `#5ad8cc12`, tintEdge `#5ad8cc57`, data `#7fb8a8`, dataSoft `#7fb8a852`, cardBg `linear-gradient(180deg, #96ffd70d, #96ffd706)`, heroBase `linear-gradient(180deg, #96ffd70f, #96ffd706)`, heroGlow `#28c8a033`, matChrome `#061812d6`, matToolbar `#03100c99`, matSheet `#0a1e18fa`, matPop `#102a22f2`, glowA `#1ebe9633`, glowB `#14788c24`, mark `linear-gradient(145deg, #8de8df, #2fb3a3 60%, #16685f)`, onTint `#08101c`.

## Ember (exact)
canvas `#0d0806`, raised `#170f0b`, fill1 `#ffdcbe13`, fill2 `#ffdcbe0b`, fill3 `#ffdcbe06`, hairline `#ffd2af1a`, hairlineStrong `#ffd2af30`, edgeLight `#ffe1c838`, tint `#f3dcc4`, tintStrong `#fff0e0`, tintFill `#f3dcc424`, tintRing `#f3dcc480`, tintFillWeak `#f3dcc40f`, tintEdge `#f3dcc44d`, data `#b9a08e`, dataSoft `#b9a08e52`, cardBg `linear-gradient(180deg, #ffdcbe0d, #ffdcbe06)`, heroBase `linear-gradient(180deg, #ffc8a012, #ffdcbe06)`, heroGlow `#e66e3238`, matChrome `#1a0f0adb`, matToolbar `#0d080699`, matSheet `#1e130efa`, matPop `#2c1d15f2`, glowA `#dc642838`, glowB `#a03c2829`, mark `linear-gradient(145deg, #ffcf9e, #d9773a 60%, #8a3a1c)`, onTint `#2a1508`.

## Violet = ForenSight "Aubergine" (exact)
canvas `#0a0614`, raised `#120b22`, fill1 `#c8b4ff14`, fill2 `#c8b4ff0c`, fill3 `#c8b4ff07`, hairline `#beaaff1f`, hairlineStrong `#beaaff36`, edgeLight `#d7c8ff3d`, tint `#9d8cff`, tintStrong `#c2b7ff`, tintFill `#9d8cff2e`, tintRing `#9d8cff94`, tintFillWeak `#9d8cff12`, tintEdge `#9d8cff5c`, data `#a297c8`, dataSoft `#a297c852`, cardBg `linear-gradient(180deg, #c8b4ff0e, #c8b4ff06)`, heroBase `linear-gradient(180deg, #c8b4ff11, #c8b4ff07)`, heroGlow `#5e5ce642`, matChrome `#120b22db`, matToolbar `#0a061499`, matSheet `#160e2afa`, matPop `#22163ef2`, glowA `#5e5ce64d`, glowB `#bf5af224`, mark `linear-gradient(145deg, #c2b7ff, #5e5ce6 60%, #3a2a9a)`, onTint `#0f0a24`.

## Crimson (Ember's recipe, rose hue — same alphas as Ember)
canvas `#100607`, raised `#1a0b0d`, fill1 `#ffc3c813`, fill2 `#ffc3c80b`, fill3 `#ffc3c806`, hairline `#ffb4bc1a`, hairlineStrong `#ffb4bc30`, edgeLight `#ffd2d838`, tint `#ff8a9a`, tintStrong `#ffb3bd`, tintFill `#ff8a9a24`, tintRing `#ff8a9a80`, tintFillWeak `#ff8a9a0f`, tintEdge `#ff8a9a4d`, data `#c2939a`, dataSoft `#c2939a52`, cardBg `linear-gradient(180deg, #ffc3c80d, #ffc3c806)`, heroBase `linear-gradient(180deg, #ffa0aa12, #ffc3c806)`, heroGlow `#e0283c38`, matChrome `#1c0b0edb`, matToolbar `#10060799`, matSheet `#220e12fa`, matPop `#32161cf2`, glowA `#e0283c38`, glowB `#8c1e3c29`, mark `linear-gradient(145deg, #ffb3bd, #e0283c 60%, #7a1424)`, onTint `#2a0a10`.

## Graphite (Spruce's recipe, neutral — accent picker still applies on top)
canvas `#0b0c0f`, raised `#14161b`, fill1 `#ffffff13`, fill2 `#ffffff0b`, fill3 `#ffffff06`, hairline `#ffffff1a`, hairlineStrong `#ffffff30`, edgeLight `#ffffff38`, data `#8e96a6`, dataSoft `#8e96a652`, cardBg `linear-gradient(180deg, #ffffff0d, #ffffff06)`, heroBase `linear-gradient(180deg, #ffffff0f, #ffffff06)`, matChrome `#101217d6`, matToolbar `#0b0c0f99`, matSheet `#16181efa`, matPop `#20232af2`, labels as the shared dark block. Accent ambient keeps the two-gradient form.

## Case File = ForenSight "paper" (already the recipe; confirm)
canvas `#f2efe8`, raised `#e9e5dc`, label1 `#14161cf0`, label2 `#14161cb3`, label3 `#14161c9e`, label4 `#14161c4d`, fill1 `#28241c13`, fill2 `#28241c0b`, fill3 `#fff9`, hairline `#28241c1c`, hairlineStrong `#28241c33`, edgeLight `#ffffffe6`, cardBg `linear-gradient(180deg, #fffdf9, #fcfaf4)`, heroBase `linear-gradient(180deg, #fffdf8, #fbf8f1)`, sidebar `#e7e2d7`, sheet `#fffdf8`, ambient `radial-gradient(900px 600px at 12% -10%, <tint 8%>, #0000 70%), radial-gradient(800px 640px at 100% 110%, #d6a0461a, #0000 70%)`, status good `#248a3d`, warn `#857500`, risk `#cc4600`, bad `#d70015`.

## Surfaces (styles.css, all themes)
- `--r-card: 22px`, `--r-sheet: 30px`, `--r-sidebar: 28px`, `--r-pop: 14px`, `--r-control: 10px`, `--r-chip: 8px`.
- `.card`: `border-radius: var(--r-card); background: var(--card-bg); box-shadow: var(--shadow-card), 0 0 0 1px var(--hairline) inset; padding: var(--s6)`.
- Hero cards (Next up, Forecast): `background: radial-gradient(700px 360px at 0% 0%, var(--hero-glow), transparent 70%), var(--hero-base); padding: var(--s10)` on wide, `var(--s6)` on phone.
- Sidebar: `border-radius: var(--r-sidebar); background: var(--mat-chrome); backdrop-filter: blur(40px) saturate(170%); box-shadow: 0 1px 0 var(--edge-light) inset, 0 0 0 1px var(--hairline), 0 30px 60px -30px #000000b3`, inset 12px from the viewport edges.
- Brand mark uses `--mark`.
- Data series / chart lines use `--data` and `--data-soft`.
- Type stack `-apple-system, BlinkMacSystemFont, "SF Pro Text", "SF Pro Display", "Inter", sans-serif`.
