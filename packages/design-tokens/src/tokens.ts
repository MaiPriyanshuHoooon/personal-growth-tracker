export const modes = {
  light: {
    scheme: "light",
    canvas: "#f2efe8",
    raised: "#e9e5dc",
    label1: "rgba(20, 22, 28, .92)",
    label2: "rgba(20, 22, 28, .72)",
    label3: "rgba(20, 22, 28, .6)",
    label4: "rgba(20, 22, 28, .3)",
    fill1: "rgba(40, 36, 28, .08)",
    fill2: "rgba(40, 36, 28, .05)",
    fill3: "rgba(40, 36, 28, .028)",
    hairline: "rgba(40, 36, 28, .1)",
    hairlineStrong: "rgba(40, 36, 28, .18)",
    edgeLight: "rgba(255, 255, 255, .9)",
    matChrome: "rgba(231, 226, 215, .9)",
    matToolbar: "rgba(242, 239, 232, .75)",
    matSheet: "rgba(255, 253, 248, .98)",
    matPop: "rgba(255, 254, 251, .97)",
    shadowCard: "0 1px 0 rgba(255, 255, 255, .9) inset, 0 1px 2px rgba(60, 48, 25, .05), 0 12px 32px -14px rgba(60, 48, 25, .18)",
    shadowSheet: "0 1px 0 var(--edge-light) inset, 0 40px 90px -24px rgba(60, 48, 25, .3), 0 12px 28px -12px rgba(60, 48, 25, .18)",
    shadowPop: "0 1px 0 rgba(255, 255, 255, .9) inset, 0 18px 40px -12px rgba(60, 48, 25, .24)",
    cardBg: "linear-gradient(180deg, #fffdf9, #fcfaf4)",
    lgBlurSm: "16px",
    lgBlurBar: "28px",
    lgBlurSheet: "40px",
    lgSaturate: "180%",
    lgRim: "rgba(255, 255, 255, .95)",
    lgSpecular: "rgba(255, 255, 255, .55)",
    lgShadow: "0 10px 30px -10px rgba(60, 48, 25, .26), 0 2px 6px rgba(60, 48, 25, .09)",
  },
  dark: {
    scheme: "dark",
    canvas: "#1c1c1e",
    raised: "#2c2c2e",
    label1: "#f5f5f7",
    label2: "rgba(245, 245, 247, .68)",
    label3: "rgba(245, 245, 247, .56)",
    label4: "rgba(245, 245, 247, .3)",
    fill1: "rgba(255, 255, 255, .095)",
    fill2: "rgba(255, 255, 255, .055)",
    fill3: "rgba(255, 255, 255, .03)",
    hairline: "rgba(255, 255, 255, .09)",
    hairlineStrong: "rgba(255, 255, 255, .17)",
    edgeLight: "rgba(255, 255, 255, .22)",
    matChrome: "rgba(44, 44, 46, .72)",
    matToolbar: "rgba(28, 28, 30, .6)",
    matSheet: "rgba(44, 44, 46, .97)",
    matPop: "rgba(58, 58, 60, .94)",
    shadowCard: "0 1px 0 rgba(255, 255, 255, .05) inset, 0 12px 32px -16px rgba(0, 0, 0, .6)",
    shadowSheet: "0 1px 0 var(--edge-light) inset, 0 40px 90px -24px rgba(0, 0, 0, .75), 0 12px 28px -12px rgba(0, 0, 0, .5)",
    shadowPop: "0 1px 0 rgba(255, 255, 255, .12) inset, 0 18px 40px -12px rgba(0, 0, 0, .7)",
    cardBg: "linear-gradient(180deg, rgba(255, 255, 255, .06), rgba(255, 255, 255, .032))",
    lgBlurSm: "16px",
    lgBlurBar: "28px",
    lgBlurSheet: "40px",
    lgSaturate: "180%",
    lgRim: "rgba(255, 255, 255, .38)",
    lgSpecular: "rgba(255, 255, 255, .2)",
    lgShadow: "0 14px 36px -12px rgba(0, 0, 0, .7), 0 2px 8px rgba(0, 0, 0, .35)",
  },
} as const;

export const scenes = {
  light: {
    sceneSnow: "#8fb8e8",
    scenePetal: "#f08ca6",
    sceneShimmer: "#f2a93b",
    sceneRain: "#5f86c9",
    sceneLeafA: "#c25a1a",
    sceneLeafB: "#b08a14",
    sceneLeafC: "#a32f2f",
    sceneStar: "#5b5fc7",
    sceneStarWarm: "#b0661c",
    sceneStarCool: "#2f6fb5",
    sceneNebulaA: "#c9a6f5",
    sceneNebulaB: "#a6c8f5",
    sceneRipple: "#5aaee0",
    sceneAuroraMint: "#2fa38a",
    sceneDeepA: "#e9e4fb",
    sceneDeepB: "#f5f5f7",
    sceneWaterA: "#dff3fb",
    sceneWaterB: "#bfe3f2",
  },
  dark: {
    sceneSnow: "#eaf4ff",
    scenePetal: "#ffb7c5",
    sceneShimmer: "#ffd98a",
    sceneRain: "#a9c7ff",
    sceneLeafA: "#e0812e",
    sceneLeafB: "#e0b83a",
    sceneLeafC: "#d65a4a",
    sceneStar: "#ffffff",
    sceneStarWarm: "#ffe2b0",
    sceneStarCool: "#b5d4ff",
    sceneNebulaA: "#4b2a9a",
    sceneNebulaB: "#1f4a8f",
    sceneRipple: "#7fe0ff",
    sceneAuroraMint: "#5eead4",
    sceneDeepA: "#05060f",
    sceneDeepB: "#12103a",
    sceneWaterA: "#04202f",
    sceneWaterB: "#0a3b52",
  },
} as const;

export const status = {
  good: { dark: "#30d158", light: "#248a3d" },
  warn: { dark: "#ffd60a", light: "#8a6d00" },
  risk: { dark: "#ff9f0a", light: "#c45a00" },
  bad: { dark: "#ff453a", light: "#d70015" },
} as const;

export const type = {
  caption: { size: 11, lineHeight: 14, tracking: 0.012 },
  footnote: { size: 12, lineHeight: 16, tracking: 0.004 },
  subhead: { size: 13, lineHeight: 18, tracking: -0.006 },
  body: { size: 15, lineHeight: 21, tracking: -0.011 },
  callout: { size: 16, lineHeight: 22, tracking: -0.016 },
  headline: { size: 17, lineHeight: 22, tracking: -0.021 },
  title3: { size: 20, lineHeight: 26, tracking: -0.024 },
  title2: { size: 26, lineHeight: 32, tracking: -0.028 },
  title1: { size: 34, lineHeight: 40, tracking: -0.032 },
  display: { size: 76, lineHeight: 76, tracking: -0.045 },
} as const;

export const space = { s1: 4, s2: 8, s3: 12, s4: 16, s5: 20, s6: 24, s8: 32, s10: 40, s12: 48, s16: 64 } as const;

export const radius = { pill: 999, chip: 8, control: 10, row: 14, pop: 14, card: 22, sheet: 30, sidebar: 28 } as const;

export const motion = { ease: "cubic-bezier(.32, .72, 0, 1)", fast: 120, base: 280, sheet: 420 } as const;

const channels = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];
const rgba = (hex: string, alpha: number) => `rgba(${channels(hex).join(", ")}, ${alpha})`;

const tintSet = (
  mode: "light" | "dark",
  from: string,
  to: string,
  tint: string,
  tintStrong: string,
  onTint: string,
) => {
  const dark = mode === "dark";
  return {
    tint,
    tintStrong,
    tintFill: rgba(tint, dark ? 0.18 : 0.12),
    tintRing: rgba(tint, dark ? 0.8 : 0.9),
    tintFillWeak: rgba(tint, dark ? 0.08 : 0.06),
    tintEdge: rgba(tint, dark ? 0.34 : 0.3),
    onTint,
    heroGlow: rgba(tint, dark ? 0.26 : 0.14),
    lgTint: rgba(tint, dark ? 0.08 : 0.06),
    ambient: [
      `radial-gradient(900px 640px at 18% -8%, ${rgba(from, dark ? 0.24 : 0.1)}, transparent 70%)`,
      `radial-gradient(800px 700px at 100% 108%, ${rgba(to, dark ? 0.2 : 0.08)}, transparent 70%)`,
      `radial-gradient(600px 420px at 70% 20%, ${rgba(from, dark ? 0.07 : 0.04)}, transparent 70%)`,
    ].join(", "),
  };
};

const accent = (
  from: string,
  to: string,
  light: [string, string, string],
  dark: [string, string, string],
) => ({
  from,
  to,
  light: tintSet("light", from, to, ...light),
  dark: tintSet("dark", from, to, ...dark),
});

export const accents = {
  azure: accent("#64d2ff", "#0a84ff", ["#0071e3", "#005bb5", "#ffffff"], ["#64b5ff", "#8fcaff", "#1d1d1f"]),
  spruce: accent("#4fb286", "#1f5f45", ["#1f6f50", "#175a40", "#ffffff"], ["#4fb286", "#6fcaa0", "#1d1d1f"]),
  ember: accent("#ff8a3d", "#e8412c", ["#c4440f", "#a8360a", "#ffffff"], ["#ff8a3d", "#ffa467", "#1d1d1f"]),
  violet: accent("#bf5af2", "#5e5ce6", ["#7a3fd1", "#6228b0", "#ffffff"], ["#bf5af2", "#d08cff", "#1d1d1f"]),
  crimson: accent("#ff6b6b", "#c81e3a", ["#c81e3a", "#a3152e", "#ffffff"], ["#ff6b6b", "#ff8e8e", "#1d1d1f"]),
} as const;

const luminance = (hex: string) => {
  const [r, g, b] = channels(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

export const contrastRatio = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
};

export const composite = (color: string, over: string) => {
  const match = color.match(/rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*(?:,\s*([\d.]+)\s*)?\)/i);
  const [fg, alpha] = match
    ? ([[Number(match[1]), Number(match[2]), Number(match[3])], match[4] === undefined ? 1 : Number(match[4])] as const)
    : ([channels(color), 1] as const);
  const base = channels(over);
  return `#${fg
    .map((v, i) => Math.round(v * alpha + (base[i] ?? 0) * (1 - alpha)).toString(16).padStart(2, "0"))
    .join("")}`;
};

const roomBase = (
  canvas: string,
  raised: string,
  fill: string,
  edgeLight: string,
  mats: [string, string, string, string],
  cardBg: string,
) => ({
  canvas,
  raised,
  label1: "rgba(246, 248, 252, .95)",
  label2: "rgba(224, 230, 242, .70)",
  label3: "rgba(212, 220, 236, .66)",
  label4: "rgba(212, 220, 236, .32)",
  fill1: `rgba(${fill}, .095)`,
  fill2: `rgba(${fill}, .055)`,
  fill3: `rgba(${fill}, .03)`,
  hairline: `rgba(${fill}, .09)`,
  hairlineStrong: `rgba(${fill}, .17)`,
  edgeLight,
  matChrome: mats[0],
  matToolbar: mats[1],
  matSheet: mats[2],
  matPop: mats[3],
  cardBg,
});

const room = (
  from: string,
  to: string,
  base: ReturnType<typeof roomBase>,
  tint: [string, string, string],
) => ({ from, to, base, tint: tintSet("dark", from, to, ...tint) });

export const rooms = {
  spruce: room(
    "#1ebe96",
    "#14788c",
    roomBase(
      "#03100c",
      "#071a14",
      "150, 255, 215",
      "rgba(180, 255, 230, .22)",
      ["rgba(6, 24, 18, .84)", "rgba(3, 16, 12, .6)", "rgba(10, 30, 24, .98)", "rgba(16, 42, 34, .95)"],
      "linear-gradient(180deg, rgba(150, 255, 215, .05), rgba(150, 255, 215, .024))",
    ),
    ["#5ad8cc", "#8de8df", "#03100c"],
  ),
  ember: room(
    "#dc6428",
    "#a03c28",
    roomBase(
      "#0d0806",
      "#170f0b",
      "255, 220, 190",
      "rgba(255, 225, 200, .22)",
      ["rgba(26, 15, 10, .86)", "rgba(13, 8, 6, .6)", "rgba(30, 19, 14, .98)", "rgba(44, 29, 21, .95)"],
      "linear-gradient(180deg, rgba(255, 220, 190, .05), rgba(255, 220, 190, .022))",
    ),
    ["#f3dcc4", "#fff0e0", "#2a1508"],
  ),
  violet: room(
    "#7b5cff",
    "#bf5af2",
    roomBase(
      "#0b0a18",
      "#13112a",
      "200, 180, 255",
      "rgba(200, 180, 255, .2)",
      ["rgba(18, 14, 38, .86)", "rgba(11, 10, 24, .6)", "rgba(24, 20, 48, .98)", "rgba(36, 30, 70, .95)"],
      "linear-gradient(180deg, rgba(200, 180, 255, .055), rgba(200, 180, 255, .025))",
    ),
    ["#a98bff", "#c9b8ff", "#120b26"],
  ),
  crimson: room(
    "#e0283c",
    "#8c1e3c",
    roomBase(
      "#110608",
      "#1a0b0e",
      "255, 190, 200",
      "rgba(255, 190, 200, .2)",
      ["rgba(28, 11, 15, .86)", "rgba(17, 6, 8, .6)", "rgba(34, 14, 19, .98)", "rgba(50, 22, 29, .95)"],
      "linear-gradient(180deg, rgba(255, 190, 200, .05), rgba(255, 190, 200, .022))",
    ),
    ["#ff8a9a", "#ffb3bd", "#2a0a10"],
  ),
} as const;
