import { describe, expect, it } from "vitest";
import * as tokens from "./tokens";
import { toCss } from "./css";

type Bag = Record<string, Record<string, string>>;
type AccentSet = Record<string, { from: string; to: string; light: Record<string, string>; dark: Record<string, string> }>;
const exported = <T,>(name: string) => (tokens as unknown as Record<string, T | undefined>)[name];
const modes = () => exported<Bag>("modes") ?? {};
const accents = () => exported<AccentSet>("accents") ?? {};
const status = () => exported<Bag>("status") ?? {};
type RoomSet = Record<string, { from: string; to: string; base: Record<string, string>; tint: Record<string, string> }>;
const rooms = () => exported<RoomSet>("rooms") ?? {};
const composite = (rgba: string, over: string) =>
  exported<(a: string, b: string) => string>("composite")?.(rgba, over) ?? "";
const { contrastRatio } = tokens;

const HEX = /^#[0-9a-f]{6}$/i;
const modeNames = ["light", "dark"] as const;
const accentNames = ["azure", "spruce", "ember", "violet", "crimson", "mono"] as const;
const statusNames = ["good", "warn", "risk", "bad"] as const;
const roomNames = ["spruce", "ember", "violet", "crimson"] as const;

const modeVars = [
  ["canvas", "--canvas"],
  ["raised", "--canvas-raised"],
  ["label1", "--label-1"],
  ["label2", "--label-2"],
  ["label3", "--label-3"],
  ["label4", "--label-4"],
  ["fill1", "--fill-1"],
  ["fill2", "--fill-2"],
  ["fill3", "--fill-3"],
  ["hairline", "--hairline"],
  ["hairlineStrong", "--hairline-strong"],
  ["edgeLight", "--edge-light"],
  ["matChrome", "--mat-chrome"],
  ["matToolbar", "--mat-toolbar"],
  ["matSheet", "--mat-sheet"],
  ["matPop", "--mat-pop"],
  ["shadowCard", "--shadow-card"],
  ["shadowSheet", "--shadow-sheet"],
  ["shadowPop", "--shadow-pop"],
  ["cardBg", "--card-bg"],
  ["heroBase", "--hero-base"],
  ["lgBlurSm", "--lg-blur-sm"],
  ["lgBlurBar", "--lg-blur-bar"],
  ["lgBlurSheet", "--lg-blur-sheet"],
  ["lgSaturate", "--lg-saturate"],
  ["lgRim", "--lg-rim"],
  ["lgSpecular", "--lg-specular"],
  ["lgShadow", "--lg-shadow"],
] as const;

const roomBaseKeys = [
  "canvas",
  "raised",
  "label1",
  "label2",
  "label3",
  "label4",
  "fill1",
  "fill2",
  "fill3",
  "hairline",
  "hairlineStrong",
  "edgeLight",
  "matChrome",
  "matToolbar",
  "matSheet",
  "matPop",
  "cardBg",
] as const;
const roomBaseVars = modeVars.filter(([key]) => (roomBaseKeys as readonly string[]).includes(key));

const accentVars = [
  ["tint", "--tint"],
  ["tintStrong", "--tint-strong"],
  ["tintFill", "--tint-fill"],
  ["tintRing", "--tint-ring"],
  ["tintFillWeak", "--tint-fill-weak"],
  ["tintEdge", "--tint-edge"],
  ["onTint", "--on-tint"],
  ["heroGlow", "--hero-glow"],
  ["ambient", "--ambient"],
  ["lgTint", "--lg-tint"],
] as const;

const sharedDarkLabels = {
  label1: "#f6f8fcf2",
  label2: "#e0e6f2b3",
  label3: "#d4dceca8",
  label4: "#d4dcec52",
} as const;

const modeBase = {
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
    cardBg: "linear-gradient(180deg, #fffdf9, #fcfaf4)",
    heroBase: "linear-gradient(180deg, #fffdf8, #fbf8f1)",
    lgBlurSm: "16px",
    lgBlurBar: "28px",
    lgBlurSheet: "40px",
    lgSaturate: "180%",
  },
  dark: {
    scheme: "dark",
    canvas: "#0b0c0f",
    raised: "#14161b",
    ...sharedDarkLabels,
    fill1: "#ffffff13",
    fill2: "#ffffff0b",
    fill3: "#ffffff06",
    hairline: "#ffffff1a",
    hairlineStrong: "#ffffff30",
    edgeLight: "#ffffff38",
    data: "#8e96a6",
    dataSoft: "#8e96a652",
    cardBg: "linear-gradient(180deg, #ffffff0d, #ffffff06)",
    heroBase: "linear-gradient(180deg, #ffffff0f, #ffffff06)",
    matChrome: "#101217d6",
    matToolbar: "#0b0c0f99",
    matSheet: "#16181efa",
    matPop: "#20232af2",
    lgBlurSm: "16px",
    lgBlurBar: "28px",
    lgBlurSheet: "40px",
    lgSaturate: "180%",
  },
} as const;

const gradients = {
  azure: { from: "#64d2ff", to: "#0a84ff" },
  spruce: { from: "#4fb286", to: "#1f5f45" },
  ember: { from: "#ff8a3d", to: "#e8412c" },
  violet: { from: "#bf5af2", to: "#5e5ce6" },
  crimson: { from: "#ff6b6b", to: "#c81e3a" },
  mono: { from: "#f5f5f7", to: "#1d1d1f" },
} as const;

const roomShared = {
  ...sharedDarkLabels,
  good: "#30d158",
  warn: "#eee617",
  risk: "#ff6f1c",
  bad: "#ff453a",
  shadowCard: "0 1px 0 #ffffff0a inset, 0 12px 32px -16px #0009",
  shadowSheet: "0 1px 0 var(--edge-light) inset, 0 40px 90px -24px #000000bf, 0 12px 28px -12px #00000080",
  shadowPop: "0 1px 0 #ffffff1f inset, 0 18px 40px -12px #000000b3",
} as const;

const roomAmbient = (glowA: string, glowB: string) =>
  `radial-gradient(900px 640px at 18% -8%, ${glowA}, #0000 70%), radial-gradient(800px 700px at 100% 108%, ${glowB}, #0000 70%)`;

const roomSpec = (own: Record<string, string> & { glowA: string; glowB: string }): Record<string, string> & { glowA: string; glowB: string } => ({
  ...roomShared,
  ...own,
  ambient: roomAmbient(own.glowA, own.glowB),
});

const roomExact = {
  spruce: roomSpec({
    canvas: "#03100c",
    raised: "#071a14",
    fill1: "#96ffd713",
    fill2: "#96ffd70b",
    fill3: "#96ffd706",
    hairline: "#8cf0cd1c",
    hairlineStrong: "#8cf0cd33",
    edgeLight: "#b4ffe638",
    tint: "#5ad8cc",
    tintStrong: "#8de8df",
    tintFill: "#5ad8cc2b",
    tintRing: "#5ad8cc8c",
    tintFillWeak: "#5ad8cc12",
    tintEdge: "#5ad8cc57",
    data: "#7fb8a8",
    dataSoft: "#7fb8a852",
    cardBg: "linear-gradient(180deg, #96ffd70d, #96ffd706)",
    heroBase: "linear-gradient(180deg, #96ffd70f, #96ffd706)",
    heroGlow: "#28c8a033",
    matChrome: "#061812d6",
    matToolbar: "#03100c99",
    matSheet: "#0a1e18fa",
    matPop: "#102a22f2",
    glowA: "#1ebe9633",
    glowB: "#14788c24",
    mark: "linear-gradient(145deg, #8de8df, #2fb3a3 60%, #16685f)",
    onTint: "#08101c",
  }),
  ember: roomSpec({
    canvas: "#0d0806",
    raised: "#170f0b",
    fill1: "#ffdcbe13",
    fill2: "#ffdcbe0b",
    fill3: "#ffdcbe06",
    hairline: "#ffd2af1a",
    hairlineStrong: "#ffd2af30",
    edgeLight: "#ffe1c838",
    tint: "#f3dcc4",
    tintStrong: "#fff0e0",
    tintFill: "#f3dcc424",
    tintRing: "#f3dcc480",
    tintFillWeak: "#f3dcc40f",
    tintEdge: "#f3dcc44d",
    data: "#b9a08e",
    dataSoft: "#b9a08e52",
    cardBg: "linear-gradient(180deg, #ffdcbe0d, #ffdcbe06)",
    heroBase: "linear-gradient(180deg, #ffc8a012, #ffdcbe06)",
    heroGlow: "#e66e3238",
    matChrome: "#1a0f0adb",
    matToolbar: "#0d080699",
    matSheet: "#1e130efa",
    matPop: "#2c1d15f2",
    glowA: "#dc642838",
    glowB: "#a03c2829",
    mark: "linear-gradient(145deg, #ffcf9e, #d9773a 60%, #8a3a1c)",
    onTint: "#2a1508",
  }),
  violet: roomSpec({
    canvas: "#0a0614",
    raised: "#120b22",
    fill1: "#c8b4ff14",
    fill2: "#c8b4ff0c",
    fill3: "#c8b4ff07",
    hairline: "#beaaff1f",
    hairlineStrong: "#beaaff36",
    edgeLight: "#d7c8ff3d",
    tint: "#9d8cff",
    tintStrong: "#c2b7ff",
    tintFill: "#9d8cff2e",
    tintRing: "#9d8cff94",
    tintFillWeak: "#9d8cff12",
    tintEdge: "#9d8cff5c",
    data: "#a297c8",
    dataSoft: "#a297c852",
    cardBg: "linear-gradient(180deg, #c8b4ff0e, #c8b4ff06)",
    heroBase: "linear-gradient(180deg, #c8b4ff11, #c8b4ff07)",
    heroGlow: "#5e5ce642",
    matChrome: "#120b22db",
    matToolbar: "#0a061499",
    matSheet: "#160e2afa",
    matPop: "#22163ef2",
    glowA: "#5e5ce64d",
    glowB: "#bf5af224",
    mark: "linear-gradient(145deg, #c2b7ff, #5e5ce6 60%, #3a2a9a)",
    onTint: "#0f0a24",
  }),
  crimson: roomSpec({
    canvas: "#100607",
    raised: "#1a0b0d",
    fill1: "#ffc3c813",
    fill2: "#ffc3c80b",
    fill3: "#ffc3c806",
    hairline: "#ffb4bc1a",
    hairlineStrong: "#ffb4bc30",
    edgeLight: "#ffd2d838",
    tint: "#ff8a9a",
    tintStrong: "#ffb3bd",
    tintFill: "#ff8a9a24",
    tintRing: "#ff8a9a80",
    tintFillWeak: "#ff8a9a0f",
    tintEdge: "#ff8a9a4d",
    data: "#c2939a",
    dataSoft: "#c2939a52",
    cardBg: "linear-gradient(180deg, #ffc3c80d, #ffc3c806)",
    heroBase: "linear-gradient(180deg, #ffa0aa12, #ffc3c806)",
    heroGlow: "#e0283c38",
    matChrome: "#1c0b0edb",
    matToolbar: "#10060799",
    matSheet: "#220e12fa",
    matPop: "#32161cf2",
    glowA: "#e0283c38",
    glowB: "#8c1e3c29",
    mark: "linear-gradient(145deg, #ffb3bd, #e0283c 60%, #7a1424)",
    onTint: "#2a0a10",
  }),
} as const;

const roomValues = Object.fromEntries(
  roomNames.map((room) => [room, { from: roomExact[room].glowA.slice(0, 7), to: roomExact[room].glowB.slice(0, 7) }]),
) as Record<(typeof roomNames)[number], { from: string; to: string }>;

const roomAll = (room: string): Record<string, string | undefined> => ({ ...rooms()[room]?.base, ...rooms()[room]?.tint });

const statusValues = {
  good: { dark: "#30d158", light: "#248a3d" },
  warn: { dark: "#ffd60a", light: "#857500" },
  risk: { dark: "#ff9f0a", light: "#cc4600" },
  bad: { dark: "#ff453a", light: "#d70015" },
} as const;

const caseFileAmbientTail = "radial-gradient(800px 640px at 100% 110%, #d6a0461a, #0000 70%)";
const caseFileAmbientHead = "radial-gradient(900px 600px at 12% -10%, ";
const radialCount = (value: string | undefined) => (value ?? "").match(/radial-gradient\(/g)?.length ?? 0;

const typeRamp = {
  caption: [11, 14, 0.012],
  footnote: [12, 16, 0.004],
  subhead: [13, 18, -0.006],
  body: [15, 21, -0.011],
  callout: [16, 22, -0.016],
  headline: [17, 22, -0.021],
  title3: [20, 26, -0.024],
  title2: [26, 32, -0.028],
  title1: [34, 40, -0.032],
  display: [76, 76, -0.045],
} as const;

const spaceScale = { s1: 4, s2: 8, s3: 12, s4: 16, s5: 20, s6: 24, s8: 32, s10: 40, s12: 48, s16: 64 } as const;
const radiusScale = { pill: 999, chip: 8, control: 10, row: 14, pop: 14, card: 22, sheet: 30, sidebar: 28 } as const;
const motionScale = { ease: "cubic-bezier(.32,.72,0,1)", fast: 120, base: 280, sheet: 420 } as const;

const squash = (v: string | undefined) => (v ?? "").replace(/\s+/g, "").toLowerCase();
const expectSameValue = (actual: string | undefined, expected: string | undefined) => {
  expect(squash(expected)).not.toBe("");
  expect(squash(actual)).toBe(squash(expected));
};

const hue = (hex: string) => {
  const channel = (i: number) => parseInt(hex.slice(i, i + 2), 16) / 255;
  const r = channel(1);
  const g = channel(3);
  const b = channel(5);
  const max = Math.max(r, g, b);
  const d = max - Math.min(r, g, b);
  if (d === 0) return 0;
  const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return (h * 60 + 360) % 360;
};

const hueDistance = (a: number, b: number) => {
  const d = Math.abs(a - b) % 360;
  return Math.min(d, 360 - d);
};

const distanceToArc = (h: number, from: number, to: number) => {
  const span = hueDistance(from, to);
  const toFrom = hueDistance(h, from);
  const toTo = hueDistance(h, to);
  return Math.abs(toFrom + toTo - span) < 0.5 ? 0 : Math.min(toFrom, toTo);
};

describe("modes", () => {
  it("has exactly light and dark", () => {
    expect(Object.keys(modes()).sort()).toEqual(["dark", "light"]);
  });

  it.each(modeNames.flatMap((mode) => modeVars.map(([key]) => [mode, key] as const)))(
    "%s.%s is a non-empty string",
    (mode, key) => {
      const value = modes()[mode]?.[key];
      expect(typeof value).toBe("string");
      expect(value?.trim().length).toBeGreaterThan(0);
    },
  );

  it.each(modeNames.flatMap((mode) => Object.entries(modeBase[mode]).map(([key, value]) => [mode, key, value] as const)))(
    "%s.%s is exactly %s",
    (mode, key, value) => {
      expect(modes()[mode]?.[key]).toBe(value);
    },
  );

  it.each(accentNames.map((name) => [name] as const))("Case File %s ambient is the two ForenSight paper gradients", (name) => {
    const ambient = accents()[name]?.light?.ambient ?? "";
    expect(radialCount(ambient)).toBe(2);
    expect(ambient.startsWith(caseFileAmbientHead)).toBe(true);
    expect(ambient.endsWith(`, #0000 70%), ${caseFileAmbientTail}`)).toBe(true);
  });

  it.each(accentNames.map((name) => [name] as const))("Graphite %s ambient keeps exactly two radial gradients", (name) => {
    const ambient = accents()[name]?.dark?.ambient ?? "";
    expect(radialCount(ambient)).toBe(2);
    expect(ambient).toMatch(/^radial-gradient\(900px 640px at 18% -8%, .+, #0000 70%\), radial-gradient\(800px 700px at 100% 108%, .+, #0000 70%\)$/);
  });

  it.each(["canvas", "raised", "cardBg"] as const)("Case File light.%s is not pure white", (key) => {
    const value = squash(modes().light?.[key]);
    expect(value).not.toBe("");
    expect(value).not.toContain("#ffffff");
    expect(value).not.toContain("#fff,");
    expect(value).not.toMatch(/rgba?\(255,255,255(,1)?\)/);
  });
});

describe("rooms", () => {
  it("has exactly spruce, ember, violet and crimson", () => {
    expect(Object.keys(rooms()).sort()).toEqual([...roomNames].sort());
  });

  it.each(roomNames.flatMap((room) => roomBaseKeys.map((key) => [room, key] as const)))(
    "%s.base.%s is a non-empty string",
    (room, key) => {
      const value = rooms()[room]?.base?.[key];
      expect(typeof value).toBe("string");
      expect(value?.trim().length).toBeGreaterThan(0);
    },
  );

  it.each(roomNames.flatMap((room) => accentVars.map(([key]) => [room, key] as const)))(
    "%s.tint.%s is a non-empty string",
    (room, key) => {
      const value = rooms()[room]?.tint?.[key];
      expect(typeof value).toBe("string");
      expect(value?.trim().length).toBeGreaterThan(0);
    },
  );

  it.each(roomNames.flatMap((room) => (["from", "to"] as const).map((stop) => [room, stop, roomValues[room][stop]] as const)))(
    "%s.%s glow is %s",
    (room, stop, value) => {
      expect(rooms()[room]?.[stop]?.toLowerCase()).toBe(value);
    },
  );

  it.each(roomNames.flatMap((room) => Object.entries(roomExact[room]).map(([key, value]) => [room, key, value] as const)))(
    "%s.%s is exactly %s",
    (room, key, value) => {
      expect(roomAll(room)[key]).toBe(value);
    },
  );

  it.each(roomNames.map((room) => [room] as const))("%s ambient is exactly two radial gradients", (room) => {
    expect(radialCount(roomAll(room).ambient)).toBe(2);
  });

  it.each(roomNames.map((room) => [room] as const))("%s tint is not the bad status red", (room) => {
    expect(rooms()[room]?.tint?.tint?.toLowerCase()).not.toBe(statusValues.bad.dark);
  });
});

describe("accents", () => {
  it("has exactly the six accents", () => {
    expect(Object.keys(accents()).sort()).toEqual([...accentNames].sort());
  });

  it.each(accentNames.flatMap((name) => (["from", "to"] as const).map((stop) => [name, stop, gradients[name][stop]] as const)))(
    "%s.%s is %s",
    (name, stop, value) => {
      expect(accents()[name]?.[stop]?.toLowerCase()).toBe(value);
    },
  );

  it.each(accentNames.flatMap((name) => modeNames.flatMap((mode) => accentVars.map(([key]) => [name, mode, key] as const))))(
    "%s.%s.%s is a non-empty string",
    (name, mode, key) => {
      const value = accents()[name]?.[mode]?.[key];
      expect(typeof value).toBe("string");
      expect(value?.trim().length).toBeGreaterThan(0);
    },
  );

  it.each(accentNames.flatMap((name) => modeNames.flatMap((mode) => (["tint", "tintStrong", "onTint"] as const).map((key) => [name, mode, key] as const))))(
    "%s.%s.%s is a 6-digit hex colour",
    (name, mode, key) => {
      expect(accents()[name]?.[mode]?.[key] ?? "").toMatch(HEX);
    },
  );

  it.each(accentNames.flatMap((name) => modeNames.map((mode) => [name, mode] as const)))(
    "%s %s tint stays within 15deg of its gradient hue",
    (name, mode) => {
      const tint = accents()[name]?.[mode]?.tint ?? "";
      expect(tint).toMatch(HEX);
      expect(distanceToArc(hue(tint), hue(gradients[name].from), hue(gradients[name].to))).toBeLessThanOrEqual(15);
    },
  );
});

describe("status", () => {
  it("has exactly good, warn, risk, bad", () => {
    expect(Object.keys(status()).sort()).toEqual([...statusNames].sort());
  });

  it.each(statusNames.flatMap((name) => modeNames.map((mode) => [name, mode, statusValues[name][mode]] as const)))(
    "%s.%s is %s",
    (name, mode, value) => {
      expect(status()[name]?.[mode]?.toLowerCase()).toBe(value);
    },
  );
});

describe("scales", () => {
  it("type ramp has exactly the ten steps", () => {
    expect(Object.keys(exported<object>("type") ?? {}).sort()).toEqual(Object.keys(typeRamp).sort());
  });

  it.each(Object.entries(typeRamp))("type.%s matches foundation.css size, line height and tracking", (name, [size, lineHeight, tracking]) => {
    const step = exported<Record<string, { size: number; lineHeight: number; tracking: number }>>("type")?.[name];
    expect(step?.size).toBe(size);
    expect(step?.lineHeight).toBe(lineHeight);
    expect(step?.tracking).toBeCloseTo(tracking, 4);
  });

  it.each([
    ["space", spaceScale],
    ["radius", radiusScale],
    ["motion", motionScale],
  ] as const)("%s has exactly the spec keys", (name, expected) => {
    expect(Object.keys(exported<object>(name) ?? {}).sort()).toEqual(Object.keys(expected).sort());
  });

  it.each([
    ...Object.entries(spaceScale).map(([key, value]) => ["space", key, value] as const),
    ...Object.entries(radiusScale).map(([key, value]) => ["radius", key, value] as const),
    ...Object.entries(motionScale).map(([key, value]) => ["motion", key, value] as const),
  ])("%s.%s is %s", (name, key, value) => {
    const actual = exported<Record<string, string | number>>(name)?.[key];
    if (typeof value === "string") expect(squash(String(actual))).toBe(squash(value));
    else expect(actual).toBe(value);
  });
});

describe("composite", () => {
  it.each([
    ["rgba(255, 255, 255, .6)", "#000000", "#999999"],
    ["rgba(0,0,0,1)", "#ffffff", "#000000"],
    ["rgba(0, 0, 0, 0)", "#123456", "#123456"],
    ["rgba(245, 245, 247, .68)", "#1c1c1e", "#b0b0b2"],
    ["rgba(29, 29, 31, .7)", "#f5f5f7", "#5e5e60"],
    ["#0a84ff", "#1c1c1e", "#0a84ff"],
    ["#0A84FF", "#1c1c1e", "#0a84ff"],
    ["#ffffff99", "#000000", "#999999"],
    ["#FFFFFF99", "#000000", "#999999"],
    ["#00000000", "#123456", "#123456"],
    ["#96ffd713", "#03100c", "#0e221b"],
    ["#f6f8fcf2", "#0a0614", "#eaecf0"],
    ["#14161cb3", "#f2efe8", "#565759"],
    ["#fff9", "#000000", "#999999"],
    ["#0000", "#123456", "#123456"],
  ])("%s over %s is %s", (rgba, over, expected) => {
    expect(composite(rgba, over).toLowerCase()).toBe(expected);
  });
});

describe("contrastRatio", () => {
  it.each([
    ["#000000", "#FFFFFF", 21],
    ["#FFFFFF", "#000000", 21],
    ["#ffffff", "#000000", 21],
    ["#F5F5F7", "#F5F5F7", 1],
    ["#777777", "#FFFFFF", 4.48],
  ])("%s vs %s is %s", (a, b, expected) => {
    expect(contrastRatio(a, b)).toBeCloseTo(expected, 2);
  });
});

describe("contrast", () => {
  const ratio = (fg: string | undefined, bg: string | undefined) =>
    contrastRatio(composite(fg ?? "", bg ?? ""), bg ?? "");

  it.each(modeNames.flatMap((mode) => (["label1", "label2"] as const).map((key) => [mode, key] as const)))(
    "%s %s on canvas is at least 4.5",
    (mode, key) => {
      expect(ratio(modes()[mode]?.[key], modes()[mode]?.canvas)).toBeGreaterThanOrEqual(4.5);
    },
  );

  it.each(
    modeNames.flatMap((mode) =>
      accentNames.flatMap((name) =>
        (
          [
            ["tint", "canvas", 3],
            ["tintRing", "canvas", 3],
            ["onTint", "tint", 4.5],
          ] as const
        ).map(([fg, bg, min]) => [mode, name, fg, bg, min] as const),
      ),
    ),
  )("%s %s %s on %s is at least %s", (mode, name, fg, bg, min) => {
    const accent = accents()[name]?.[mode];
    const under = bg === "canvas" ? modes()[mode]?.canvas : accent?.[bg];
    expect(ratio(accent?.[fg], under)).toBeGreaterThanOrEqual(min);
  });

  it.each(modeNames.flatMap((mode) => statusNames.map((name) => [mode, name] as const)))(
    "%s status %s on canvas is at least 3",
    (mode, name) => {
      expect(ratio(status()[name]?.[mode], modes()[mode]?.canvas)).toBeGreaterThanOrEqual(3);
    },
  );

  const cardSurfaces = (cardBg: string | undefined, canvas: string | undefined) => {
    const stops = (cardBg ?? "").match(/rgba?\([^)]*\)|#[0-9a-f]{8}\b|#[0-9a-f]{6}\b|#[0-9a-f]{3,4}\b/gi) ?? [];
    expect(stops.length).toBeGreaterThan(0);
    return stops.map((stop) => composite(stop, canvas ?? ""));
  };

  const surfaces = [
    ...modeNames.map((mode) => [mode, () => modes()[mode]] as const),
    ...roomNames.map((room) => [`room ${room}`, () => rooms()[room]?.base] as const),
  ];

  it.each(surfaces.flatMap(([name, base]) => (["label1", "label2"] as const).map((key) => [name, key, base] as const)))(
    "%s %s on canvas is at least 4.5",
    (_name, key, base) => {
      expect(ratio(base()?.[key], base()?.canvas)).toBeGreaterThanOrEqual(4.5);
    },
  );

  it.each(surfaces.flatMap(([name, base]) => (["label1", "label2"] as const).map((key) => [name, key, base] as const)))(
    "%s %s on the composited card is at least 4.5",
    (_name, key, base) => {
      cardSurfaces(base()?.cardBg, base()?.canvas).forEach((card) =>
        expect(ratio(base()?.[key], card)).toBeGreaterThanOrEqual(4.5),
      );
    },
  );

  it.each(
    roomNames.flatMap((room) =>
      (
        [
          ["tint", "canvas", 3],
          ["onTint", "tint", 4.5],
        ] as const
      ).map(([fg, bg, min]) => [room, fg, bg, min] as const),
    ),
  )("room %s %s on %s is at least %s", (room, fg, bg, min) => {
    const set = rooms()[room];
    const under = bg === "canvas" ? set?.base?.canvas : set?.tint?.[bg];
    expect(ratio(set?.tint?.[fg], under)).toBeGreaterThanOrEqual(min);
  });

  it.each(roomNames.flatMap((room) => statusNames.map((name) => [room, name] as const)))(
    "room %s status %s on canvas is at least 3",
    (room, name) => {
      expect(ratio(roomAll(room)[name], roomAll(room).canvas)).toBeGreaterThanOrEqual(3);
    },
  );
});

describe("toCss", () => {
  const css = toCss();
  const canonical = (selector: string) => {
    const parts = selector.trim().match(/:not\(\[[^\]]+\]\)|\[[^\]]+\]/g);
    return parts ? [...parts].sort().join("") : selector.trim();
  };
  const parse = (source: string, media: string | null) =>
    [...source.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, selectors, body]) => ({
      media,
      selectors: (selectors ?? "").split(",").map(canonical),
      decls: Object.fromEntries(
        (body ?? "")
          .split(";")
          .map((d) => [d.slice(0, d.indexOf(":")).trim(), d.slice(d.indexOf(":") + 1).trim()] as const)
          .filter(([name]) => name.length > 0),
      ) as Record<string, string>,
    }));
  const mediaBlocks = /@media([^{]*)\{((?:[^{}]*\{[^{}]*\})*[^{}]*)\}/g;
  const rules = [
    ...parse(css.replace(mediaBlocks, ""), null),
    ...[...css.matchAll(mediaBlocks)].flatMap(([, query, inner]) => parse(inner ?? "", squash(query))),
  ];
  const systemDark = squash("(prefers-color-scheme: dark)");
  const declsFor = (selector: string, media: string | null = null) =>
    Object.assign(
      {},
      ...rules.filter((r) => r.media === media && r.selectors.includes(canonical(selector))).map((r) => r.decls),
    ) as Record<string, string>;

  const modeBlocks = [
    ["light", ":root", null],
    ["light", '[data-mode="light"]', null],
    ["dark", '[data-mode="dark"]', null],
    ["dark", ":root:not([data-mode])", systemDark],
  ] as const;

  const accentBlocks = accentNames.flatMap((name) => [
    [name, "light", `[data-accent="${name}"]`, null],
    [name, "dark", `[data-mode="dark"][data-accent="${name}"]`, null],
    [name, "dark", `:root:not([data-mode])[data-accent="${name}"]`, systemDark],
  ] as const);

  it.each(modeBlocks.flatMap(([mode, selector, media]) => modeVars.map(([key, cssVar]) => [selector, media ?? "", cssVar, mode, key, media] as const)))(
    "%s %s sets %s from %s.%s",
    (selector, _label, cssVar, mode, key, media) => {
      expectSameValue(declsFor(selector, media)[cssVar], modes()[mode]?.[key]);
    },
  );

  it.each(modeBlocks.map(([mode, selector, media]) => [selector, media ?? "", mode, media] as const))(
    "%s %s sets color-scheme: %s",
    (selector, _label, mode, media) => {
      expect(declsFor(selector, media)["color-scheme"]).toBe(mode);
    },
  );

  it.each(modeBlocks.flatMap(([mode, selector, media]) => statusNames.map((name) => [selector, media ?? "", name, statusValues[name][mode], media] as const)))(
    "%s %s sets --%s to %s",
    (selector, _label, name, value, media) => {
      expect(declsFor(selector, media)[`--${name}`]?.toLowerCase()).toBe(value);
    },
  );

  it.each(accentVars)(":root defaults %s to spruce light as %s", (key, cssVar) => {
    expectSameValue(declsFor(":root")[cssVar], accents().spruce?.light?.[key]);
  });

  it.each(accentBlocks.flatMap(([name, mode, selector, media]) => accentVars.map(([key, cssVar]) => [selector, media ?? "", cssVar, name, mode, key, media] as const)))(
    "%s %s sets %s from %s.%s.%s",
    (selector, _label, cssVar, name, mode, key, media) => {
      expectSameValue(declsFor(selector, media)[cssVar], accents()[name]?.[mode]?.[key]);
    },
  );

  it.each(accentNames)("emits --swatch-%s as a gradient of its accent", (name) => {
    expect(squash(css)).toContain(squash(`--swatch-${name}: linear-gradient(135deg, ${gradients[name].from}, ${gradients[name].to})`));
  });

  const roomSelector = (room: string) => `:root[data-mode][data-accent][data-room="${room}"]`;

  it.each(roomNames.flatMap((room) => roomBaseVars.map(([key, cssVar]) => [roomSelector(room), cssVar, room, key] as const)))(
    "%s sets %s from rooms.%s.base.%s",
    (selector, cssVar, room, key) => {
      expectSameValue(declsFor(selector)[cssVar], rooms()[room]?.base?.[key]);
    },
  );

  it.each(roomNames.flatMap((room) => accentVars.map(([key, cssVar]) => [roomSelector(room), cssVar, room, key] as const)))(
    "%s sets %s from rooms.%s.tint.%s",
    (selector, cssVar, room, key) => {
      expectSameValue(declsFor(selector)[cssVar], rooms()[room]?.tint?.[key]);
    },
  );

  const roomSpecVars = [
    ["data", "--data"],
    ["dataSoft", "--data-soft"],
    ["heroBase", "--hero-base"],
    ["heroGlow", "--hero-glow"],
    ["mark", "--mark"],
    ["ambient", "--ambient"],
    ["shadowCard", "--shadow-card"],
    ["shadowSheet", "--shadow-sheet"],
    ["shadowPop", "--shadow-pop"],
    ["good", "--good"],
    ["warn", "--warn"],
    ["risk", "--risk"],
    ["bad", "--bad"],
  ] as const;

  it.each(roomNames.flatMap((room) => roomSpecVars.map(([key, cssVar]) => [roomSelector(room), cssVar, room, key] as const)))(
    "%s sets %s to the exact spec rooms.%s.%s",
    (selector, cssVar, room, key) => {
      expect(declsFor(selector)[cssVar]).toBe(roomExact[room][key]);
    },
  );

  it.each(roomNames)("emits --swatch-room-%s as a gradient of its glow", (room) => {
    const swatch = squash(declsFor(":root")[`--swatch-room-${room}`]);
    expect(swatch).toMatch(/^linear-gradient\(/);
    expect(swatch).toContain(roomValues[room].from);
    expect(swatch).toContain(roomValues[room].to);
  });

  it.each(["--swatch-graphite", "--swatch-casefile", "--scene-swatch-calm", "--scene-swatch-autumn", "--scene-swatch-ocean", "--scene-swatch-aurora", "--scene-swatch-sakura"])(
    ":root emits %s",
    (name) => {
      expect(squash(declsFor(":root")[name])).not.toBe("");
    },
  );

  it.each(["seasonal", "winter", "monsoon", "cosmos", "spring"])("drops the removed %s scene from sceneWorlds and the swatches", (scene) => {
    expect(Object.keys(tokens.sceneWorlds)).not.toContain(scene);
    expect(declsFor(":root")[`--scene-swatch-${scene}`]).toBeUndefined();
  });

  it.each([
    ...Object.entries(typeRamp).flatMap(([name, [size, lineHeight]]) => [
      [`--fs-${name}`, `${size}px`],
      [`--lh-${name}`, `${lineHeight}px`],
    ]),
    ...Object.entries(spaceScale).map(([name, px]) => [`--${name}`, `${px}px`]),
    ...Object.entries(radiusScale).map(([name, px]) => [`--r-${name}`, `${px}px`]),
    ["--ease", motionScale.ease],
    ["--t-fast", "120ms"],
    ["--t-base", "280ms"],
    ["--t-sheet", "420ms"],
  ])(":root emits %s: %s", (name, value) => {
    expect(squash(declsFor(":root")[name])).toBe(squash(value));
  });

  it.each(Object.entries(typeRamp).map(([name, [, , tracking]]) => [`--tr-${name}`, tracking] as const))(
    ":root emits %s as %sem",
    (name, tracking) => {
      const value = declsFor(":root")[name] ?? "";
      expect(value).toMatch(/em$/);
      expect(parseFloat(value)).toBeCloseTo(tracking, 4);
    },
  );
});
