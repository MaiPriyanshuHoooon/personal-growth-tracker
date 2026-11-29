import { describe, expect, it } from "vitest";
import { accents, contrastRatio, modes } from "./tokens";
import { toCss } from "./css";

const HEX = /^#[0-9a-f]{6}$/i;
const modeNames = ["light", "dark"] as const;
const accentNames = ["ember", "spruce", "crimson", "violet", "azure"] as const;
const modeKeys = ["background", "surface", "text", "textSecondary", "separator"] as const;

const startingAccents = {
  ember: { from: "#FF8A3D", to: "#E8412C" },
  spruce: { from: "#4FB286", to: "#1F5F45" },
  crimson: { from: "#FF6B6B", to: "#C81E3A" },
  violet: { from: "#BF5AF2", to: "#5E5CE6" },
  azure: { from: "#64D2FF", to: "#0A84FF" },
} as const;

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

describe("modes", () => {
  it("has exactly light and dark", () => {
    expect(Object.keys(modes).sort()).toEqual(["dark", "light"]);
  });

  it.each(modeNames.flatMap((mode) => modeKeys.map((key) => [mode, key] as const)))(
    "%s.%s is a hex colour",
    (mode, key) => {
      expect(modes[mode][key]).toMatch(HEX);
    },
  );

  it.each([
    ["light", "background", "#F5F5F7"],
    ["light", "surface", "#FFFFFF"],
    ["light", "text", "#1D1D1F"],
    ["dark", "background", "#1C1C1E"],
    ["dark", "surface", "#2C2C2E"],
    ["dark", "text", "#F5F5F7"],
  ] as const)("%s.%s is %s", (mode, key, value) => {
    expect(modes[mode][key].toUpperCase()).toBe(value);
  });
});

describe("accents", () => {
  it("has exactly the five accents", () => {
    expect(Object.keys(accents).sort()).toEqual([...accentNames].sort());
  });

  it.each(
    accentNames.flatMap((name) => (["from", "to", "onAccent"] as const).map((key) => [name, key] as const)),
  )("%s.%s is a hex colour", (name, key) => {
    expect(accents[name][key]).toMatch(HEX);
  });

  it.each(
    accentNames.flatMap((name) => (["from", "to"] as const).map((stop) => [name, stop, startingAccents[name][stop]] as const)),
  )("%s.%s stays within 15deg of the hue of %s", (name, stop, start) => {
    expect(hueDistance(hue(accents[name][stop]), hue(start))).toBeLessThanOrEqual(15);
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

describe("WCAG AA", () => {
  it.each(
    modeNames.flatMap((mode) =>
      (["text", "textSecondary"] as const).flatMap((fg) =>
        (["background", "surface"] as const).map((bg) => [mode, fg, bg] as const),
      ),
    ),
  )("%s %s on %s is at least 4.5", (mode, fg, bg) => {
    expect(contrastRatio(modes[mode][fg], modes[mode][bg])).toBeGreaterThanOrEqual(4.5);
  });

  it.each(accentNames.flatMap((name) => (["from", "to"] as const).map((stop) => [name, stop] as const)))(
    "%s onAccent on %s is at least 4.5",
    (name, stop) => {
      expect(contrastRatio(accents[name].onAccent, accents[name][stop])).toBeGreaterThanOrEqual(4.5);
    },
  );
});

describe("toCss", () => {
  const css = toCss();
  const block = (pattern: RegExp) => css.match(pattern)?.[1] ?? "";
  const declares = (body: string, name: string, value: string) =>
    new RegExp(`${name}:\\s*${value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*(;|$)`, "i").test(body);

  const themeBlocks = {
    light: block(/:root\[data-theme="light"\][^{]*\{([^}]*)\}/),
    dark: block(/:root\[data-theme="dark"\][^{]*\{([^}]*)\}/),
    system: block(/@media \(prefers-color-scheme: dark\)\s*\{[^{]*:root:not\(\[data-theme\]\)[^{]*\{([^}]*)\}/),
  };

  const cssVars = [
    ["--bg", "background"],
    ["--surface", "surface"],
    ["--text", "text"],
    ["--text-secondary", "textSecondary"],
    ["--separator", "separator"],
    ["--shadow-card", "shadow"],
  ] as const;

  it.each([
    ':root[data-theme="light"]',
    ':root[data-theme="dark"]',
    "@media (prefers-color-scheme: dark)",
    ":root:not([data-theme])",
  ])("contains %s", (selector) => {
    expect(css).toContain(selector);
  });

  it.each(
    (["light", "dark", "system"] as const).flatMap((blockName) =>
      cssVars.map(([name, key]) => [blockName, name, key] as const),
    ),
  )("%s block sets %s from %s", (blockName, name, key) => {
    const value = modes[blockName === "system" ? "dark" : blockName][key];
    expect(declares(themeBlocks[blockName], name, value)).toBe(true);
  });

  it.each(
    accentNames.flatMap((name) =>
      (
        [
          ["--accent-from", "from"],
          ["--accent-to", "to"],
          ["--on-accent", "onAccent"],
        ] as const
      ).map(([cssVar, key]) => [name, cssVar, key] as const),
    ),
  )('[data-accent="%s"] sets %s', (name, cssVar, key) => {
    const body = block(new RegExp(`\\[data-accent="${name}"\\][^{]*\\{([^}]*)\\}`));
    expect(declares(body, cssVar, accents[name][key])).toBe(true);
  });

  it.each(accentNames)("emits --swatch-%s as a gradient of its accent", (name) => {
    expect(css).toContain(
      `--swatch-${name}: linear-gradient(135deg, ${accents[name].from}, ${accents[name].to})`,
    );
  });

  it.each([
    ["--radius-sm", "12px"],
    ["--radius-md", "16px"],
    ["--radius-lg", "20px"],
    ["--space-1", "8px"],
    ["--space-4", "32px"],
  ])("defines %s as %s", (name, value) => {
    expect(declares(css, name, value)).toBe(true);
  });
});
