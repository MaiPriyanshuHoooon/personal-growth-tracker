import { describe, expect, it } from "vitest";
import * as tokens from "./tokens";
import { toCss } from "./css";

type Bag = Record<string, Record<string, string>>;
type AccentSet = Record<string, { from: string; to: string; light: Record<string, string>; dark: Record<string, string> }>;
const exported = <T,>(name: string) => (tokens as unknown as Record<string, T | undefined>)[name];
const modes = () => exported<Bag>("modes") ?? {};
const accents = () => exported<AccentSet>("accents") ?? {};
const status = () => exported<Bag>("status") ?? {};
const composite = (rgba: string, over: string) =>
  exported<(a: string, b: string) => string>("composite")?.(rgba, over) ?? "";
const { contrastRatio } = tokens;

const HEX = /^#[0-9a-f]{6}$/i;
const modeNames = ["light", "dark"] as const;
const accentNames = ["azure", "spruce", "ember", "violet", "crimson"] as const;
const statusNames = ["good", "warn", "risk", "bad"] as const;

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
  ["lgBlurSm", "--lg-blur-sm"],
  ["lgBlurBar", "--lg-blur-bar"],
  ["lgBlurSheet", "--lg-blur-sheet"],
  ["lgSaturate", "--lg-saturate"],
  ["lgRim", "--lg-rim"],
  ["lgSpecular", "--lg-specular"],
  ["lgShadow", "--lg-shadow"],
] as const;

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

const modeBase = {
  light: { canvas: "#f5f5f7", raised: "#ffffff", label1: "#1d1d1f", scheme: "light", lgBlurSm: "16px", lgBlurBar: "28px", lgBlurSheet: "40px", lgSaturate: "180%" },
  dark: { canvas: "#1c1c1e", raised: "#2c2c2e", label1: "#f5f5f7", scheme: "dark", lgBlurSm: "16px", lgBlurBar: "28px", lgBlurSheet: "40px", lgSaturate: "180%" },
} as const;

const gradients = {
  azure: { from: "#64d2ff", to: "#0a84ff" },
  spruce: { from: "#4fb286", to: "#1f5f45" },
  ember: { from: "#ff8a3d", to: "#e8412c" },
  violet: { from: "#bf5af2", to: "#5e5ce6" },
  crimson: { from: "#ff6b6b", to: "#c81e3a" },
} as const;

const statusValues = {
  good: { dark: "#30d158", light: "#248a3d" },
  warn: { dark: "#ffd60a", light: "#8a6d00" },
  risk: { dark: "#ff9f0a", light: "#c45a00" },
  bad: { dark: "#ff453a", light: "#d70015" },
} as const;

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
    "%s.%s is %s",
    (mode, key, value) => {
      expect(modes()[mode]?.[key]?.toLowerCase()).toBe(value);
    },
  );
});

describe("accents", () => {
  it("has exactly the five accents", () => {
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
