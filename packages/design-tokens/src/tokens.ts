const darkLabels = {
  label1: "#f6f8fcf2",
  label2: "#e0e6f2b3",
  label3: "#d4dceca8",
  label4: "#d4dcec52",
} as const;

const darkShadows = {
  shadowCard: "0 1px 0 #ffffff0a inset, 0 12px 32px -16px #0009",
  shadowSheet: "0 1px 0 var(--edge-light) inset, 0 40px 90px -24px #000000bf, 0 12px 28px -12px #00000080",
  shadowPop: "0 1px 0 #ffffff1f inset, 0 18px 40px -12px #000000b3",
} as const;

export const modes = {
  light: {
    scheme: "light",
    canvas: "#f2efe8",
    raised: "#e9e5dc",
    label1: "#14161cf0",
    label2: "#14161cb3",
    label3: "#14161c9e",
    label4: "#14161c4d",
    fill1: "#28241c13",
    fill2: "#28241c0b",
    fill3: "#fff9",
    hairline: "#28241c1c",
    hairlineStrong: "#28241c33",
    edgeLight: "#ffffffe6",
    data: "#6b7080",
    dataSoft: "#6b708052",
    matChrome: "rgba(231, 226, 215, .9)",
    matToolbar: "rgba(242, 239, 232, .75)",
    matSheet: "rgba(255, 253, 248, .98)",
    matPop: "rgba(255, 254, 251, .97)",
    shadowCard: "0 1px 0 rgba(255, 255, 255, .9) inset, 0 1px 2px rgba(60, 48, 25, .05), 0 12px 32px -14px rgba(60, 48, 25, .18)",
    shadowSheet: "0 1px 0 var(--edge-light) inset, 0 40px 90px -24px rgba(60, 48, 25, .3), 0 12px 28px -12px rgba(60, 48, 25, .18)",
    shadowPop: "0 1px 0 rgba(255, 255, 255, .9) inset, 0 18px 40px -12px rgba(60, 48, 25, .24)",
    cardBg: "linear-gradient(180deg, #fffdf9, #fcfaf4)",
    heroBase: "linear-gradient(180deg, #fffdf8, #fbf8f1)",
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
    canvas: "#0b0c0f",
    raised: "#14161b",
    ...darkLabels,
    fill1: "#ffffff13",
    fill2: "#ffffff0b",
    fill3: "#ffffff06",
    hairline: "#ffffff1a",
    hairlineStrong: "#ffffff30",
    edgeLight: "#ffffff38",
    data: "#8e96a6",
    dataSoft: "#8e96a652",
    matChrome: "#101217d6",
    matToolbar: "#0b0c0f99",
    matSheet: "#16181efa",
    matPop: "#20232af2",
    ...darkShadows,
    cardBg: "linear-gradient(180deg, #ffffff0d, #ffffff06)",
    heroBase: "linear-gradient(180deg, #ffffff0f, #ffffff06)",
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
  warn: { dark: "#ffd60a", light: "#857500" },
  risk: { dark: "#ff9f0a", light: "#cc4600" },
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
    ambient: dark
      ? `radial-gradient(900px 640px at 18% -8%, ${from}3d, #0000 70%), radial-gradient(800px 700px at 100% 108%, ${to}33, #0000 70%)`
      : `radial-gradient(900px 600px at 12% -10%, ${tint}14, #0000 70%), radial-gradient(800px 640px at 100% 110%, #d6a0461a, #0000 70%)`,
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

const parseColor = (color: string): readonly [[number, number, number], number] => {
  const rgb = color.match(/rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*(?:,\s*([\d.]+)\s*)?\)/i);
  if (rgb) return [[Number(rgb[1]), Number(rgb[2]), Number(rgb[3])], rgb[4] === undefined ? 1 : Number(rgb[4])];
  const raw = color.replace("#", "");
  const full = raw.length <= 4 ? [...raw].map((c) => c + c).join("") : raw;
  const [r = 0, g = 0, b = 0, a = 255] = full.match(/../g)?.map((h) => parseInt(h, 16)) ?? [];
  return [[r, g, b], a / 255];
};

export const composite = (color: string, over: string) => {
  const [fg, alpha] = parseColor(color);
  const base = channels(over);
  return `#${fg
    .map((v, i) => Math.round(v * alpha + (base[i] ?? 0) * (1 - alpha)).toString(16).padStart(2, "0"))
    .join("")}`;
};

type BaseKey = "canvas" | "raised" | "fill1" | "fill2" | "fill3" | "hairline" | "hairlineStrong" | "edgeLight" | "matChrome" | "matToolbar" | "matSheet" | "matPop" | "cardBg" | "heroBase" | "data" | "dataSoft" | "mark" | "glowA" | "glowB";
type TintKey = "tint" | "tintStrong" | "tintFill" | "tintRing" | "tintFillWeak" | "tintEdge" | "onTint" | "heroGlow";

const roomStatus = { good: "#30d158", warn: "#eee617", risk: "#ff6f1c", bad: "#ff453a" } as const;

const roomAmbient = (glowA: string, glowB: string) =>
  `radial-gradient(900px 640px at 18% -8%, ${glowA}, #0000 70%), radial-gradient(800px 700px at 100% 108%, ${glowB}, #0000 70%)`;

const room = (
  base: Record<BaseKey, string>,
  tint: Record<TintKey, string>,
) => ({
  from: base.glowA.slice(0, 7),
  to: base.glowB.slice(0, 7),
  base: { ...darkLabels, ...darkShadows, ...roomStatus, ...base },
  tint: { ...tint, lgTint: tint.tintFillWeak, ambient: roomAmbient(base.glowA, base.glowB) },
});

export const rooms = {
  spruce: room(
    {
      canvas: "#03100c",
      raised: "#071a14",
      fill1: "#96ffd713",
      fill2: "#96ffd70b",
      fill3: "#96ffd706",
      hairline: "#8cf0cd1c",
      hairlineStrong: "#8cf0cd33",
      edgeLight: "#b4ffe638",
      matChrome: "#061812d6",
      matToolbar: "#03100c99",
      matSheet: "#0a1e18fa",
      matPop: "#102a22f2",
      cardBg: "linear-gradient(180deg, #96ffd70d, #96ffd706)",
      heroBase: "linear-gradient(180deg, #96ffd70f, #96ffd706)",
      data: "#7fb8a8",
      dataSoft: "#7fb8a852",
      mark: "linear-gradient(145deg, #8de8df, #2fb3a3 60%, #16685f)",
      glowA: "#1ebe9633",
      glowB: "#14788c24",
    },
    {
      tint: "#5ad8cc",
      tintStrong: "#8de8df",
      tintFill: "#5ad8cc2b",
      tintRing: "#5ad8cc8c",
      tintFillWeak: "#5ad8cc12",
      tintEdge: "#5ad8cc57",
      onTint: "#08101c",
      heroGlow: "#28c8a033",
    },
  ),
  ember: room(
    {
      canvas: "#0d0806",
      raised: "#170f0b",
      fill1: "#ffdcbe13",
      fill2: "#ffdcbe0b",
      fill3: "#ffdcbe06",
      hairline: "#ffd2af1a",
      hairlineStrong: "#ffd2af30",
      edgeLight: "#ffe1c838",
      matChrome: "#1a0f0adb",
      matToolbar: "#0d080699",
      matSheet: "#1e130efa",
      matPop: "#2c1d15f2",
      cardBg: "linear-gradient(180deg, #ffdcbe0d, #ffdcbe06)",
      heroBase: "linear-gradient(180deg, #ffc8a012, #ffdcbe06)",
      data: "#b9a08e",
      dataSoft: "#b9a08e52",
      mark: "linear-gradient(145deg, #ffcf9e, #d9773a 60%, #8a3a1c)",
      glowA: "#dc642838",
      glowB: "#a03c2829",
    },
    {
      tint: "#f3dcc4",
      tintStrong: "#fff0e0",
      tintFill: "#f3dcc424",
      tintRing: "#f3dcc480",
      tintFillWeak: "#f3dcc40f",
      tintEdge: "#f3dcc44d",
      onTint: "#2a1508",
      heroGlow: "#e66e3238",
    },
  ),
  violet: room(
    {
      canvas: "#0a0614",
      raised: "#120b22",
      fill1: "#c8b4ff14",
      fill2: "#c8b4ff0c",
      fill3: "#c8b4ff07",
      hairline: "#beaaff1f",
      hairlineStrong: "#beaaff36",
      edgeLight: "#d7c8ff3d",
      matChrome: "#120b22db",
      matToolbar: "#0a061499",
      matSheet: "#160e2afa",
      matPop: "#22163ef2",
      cardBg: "linear-gradient(180deg, #c8b4ff0e, #c8b4ff06)",
      heroBase: "linear-gradient(180deg, #c8b4ff11, #c8b4ff07)",
      data: "#a297c8",
      dataSoft: "#a297c852",
      mark: "linear-gradient(145deg, #c2b7ff, #5e5ce6 60%, #3a2a9a)",
      glowA: "#5e5ce64d",
      glowB: "#bf5af224",
    },
    {
      tint: "#9d8cff",
      tintStrong: "#c2b7ff",
      tintFill: "#9d8cff2e",
      tintRing: "#9d8cff94",
      tintFillWeak: "#9d8cff12",
      tintEdge: "#9d8cff5c",
      onTint: "#0f0a24",
      heroGlow: "#5e5ce642",
    },
  ),
  crimson: room(
    {
      canvas: "#100607",
      raised: "#1a0b0d",
      fill1: "#ffc3c813",
      fill2: "#ffc3c80b",
      fill3: "#ffc3c806",
      hairline: "#ffb4bc1a",
      hairlineStrong: "#ffb4bc30",
      edgeLight: "#ffd2d838",
      matChrome: "#1c0b0edb",
      matToolbar: "#10060799",
      matSheet: "#220e12fa",
      matPop: "#32161cf2",
      cardBg: "linear-gradient(180deg, #ffc3c80d, #ffc3c806)",
      heroBase: "linear-gradient(180deg, #ffa0aa12, #ffc3c806)",
      data: "#c2939a",
      dataSoft: "#c2939a52",
      mark: "linear-gradient(145deg, #ffb3bd, #e0283c 60%, #7a1424)",
      glowA: "#e0283c38",
      glowB: "#8c1e3c29",
    },
    {
      tint: "#ff8a9a",
      tintStrong: "#ffb3bd",
      tintFill: "#ff8a9a24",
      tintRing: "#ff8a9a80",
      tintFillWeak: "#ff8a9a0f",
      tintEdge: "#ff8a9a4d",
      onTint: "#2a0a10",
      heroGlow: "#e0283c38",
    },
  ),
} as const;

export const sceneWorlds = {
  calm: { sky: ["#2a2a33", "#1c1c22", "#121216"], particle: "#ffffff" },
  seasonal: { sky: ["#1d2a55", "#9a5b86", "#f0a868"], particle: "#ffffff" },
  winter: { sky: ["#0b1030", "#1c2352", "#3a3f7a"], particle: "#eaf4ff" },
  autumn: { sky: ["#6a2f3a", "#d2713a", "#f2b35c"], particle: "#e0812e" },
  spring: { sky: ["#c9b8e8", "#f4c6d6", "#fde7d8"], particle: "#ffc2d1" },
  monsoon: { sky: ["#1b222e", "#3a4658", "#5a6678"], particle: "#a9c7ff" },
  ocean: { sky: ["#f7a35c", "#d4627a", "#0b3a52"], particle: "#ffe2b0" },
  aurora: { sky: ["#050a1c", "#0f4a46", "#3a2a78"], particle: "#7dffc8" },
  cosmos: { sky: ["#05060f", "#2a1a5c", "#12103a"], particle: "#ffffff" },
} as const;
