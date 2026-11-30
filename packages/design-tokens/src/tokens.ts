export const modes = {
  light: {
    scheme: "light",
    canvas: "#f5f5f7",
    raised: "#ffffff",
    label1: "#1d1d1f",
    label2: "rgba(29, 29, 31, .7)",
    label3: "rgba(29, 29, 31, .58)",
    label4: "rgba(29, 29, 31, .3)",
    fill1: "rgba(0, 0, 0, .07)",
    fill2: "rgba(0, 0, 0, .045)",
    fill3: "rgba(0, 0, 0, .025)",
    hairline: "rgba(0, 0, 0, .08)",
    hairlineStrong: "rgba(0, 0, 0, .15)",
    edgeLight: "rgba(255, 255, 255, .9)",
    matChrome: "rgba(255, 255, 255, .72)",
    matToolbar: "rgba(245, 245, 247, .6)",
    matSheet: "rgba(255, 255, 255, .97)",
    matPop: "rgba(255, 255, 255, .94)",
    shadowCard: "0 1px 0 rgba(255, 255, 255, .9) inset, 0 1px 2px rgba(0, 0, 0, .04), 0 12px 32px -14px rgba(0, 0, 0, .14)",
    shadowSheet: "0 1px 0 var(--edge-light) inset, 0 40px 90px -24px rgba(0, 0, 0, .28), 0 12px 28px -12px rgba(0, 0, 0, .16)",
    shadowPop: "0 1px 0 rgba(255, 255, 255, .9) inset, 0 18px 40px -12px rgba(0, 0, 0, .22)",
    cardBg: "linear-gradient(180deg, rgba(255, 255, 255, .96), rgba(255, 255, 255, .82))",
    lgBlurSm: "16px",
    lgBlurBar: "28px",
    lgBlurSheet: "40px",
    lgSaturate: "180%",
    lgRim: "rgba(255, 255, 255, .95)",
    lgSpecular: "rgba(255, 255, 255, .55)",
    lgShadow: "0 10px 30px -10px rgba(0, 0, 0, .25), 0 2px 6px rgba(0, 0, 0, .08)",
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
