import { accents, modes, motion, radius, scenes, space, status, type } from "./tokens";

type ModeName = keyof typeof modes;
type AccentName = keyof typeof accents;

const kebab = (key: string) => (key === "raised" ? "canvas-raised" : key.replace(/[A-Z0-9]/g, (c) => `-${c.toLowerCase()}`));
const decls = (vars: Record<string, string | number>) =>
  Object.entries(vars)
    .map(([name, value]) => `${name}: ${value};`)
    .join(" ");

const modeVars = (mode: ModeName) => {
  const { scheme, ...rest } = modes[mode];
  return decls({
    "color-scheme": scheme,
    ...Object.fromEntries(Object.entries(rest).map(([key, value]) => [`--${kebab(key)}`, value])),
    ...Object.fromEntries(Object.entries(status).map(([name, v]) => [`--${name}`, v[mode]])),
    ...Object.fromEntries(Object.entries(scenes[mode]).map(([key, value]) => [`--${kebab(key)}`, value])),
  });
};

const accentVars = (name: AccentName, mode: ModeName) =>
  decls(Object.fromEntries(Object.entries(accents[name][mode]).map(([key, value]) => [`--${kebab(key)}`, value])));

const scales = decls({
  ...Object.fromEntries(Object.entries(accents).map(([n, a]) => [`--swatch-${n}`, `linear-gradient(135deg, ${a.from}, ${a.to})`])),
  ...Object.fromEntries(Object.entries(type).flatMap(([n, t]) => [[`--fs-${n}`, `${t.size}px`], [`--lh-${n}`, `${t.lineHeight}px`], [`--tr-${n}`, `${t.tracking}em`]])),
  ...Object.fromEntries(Object.entries(space).map(([n, px]) => [`--${n}`, `${px}px`])),
  ...Object.fromEntries(Object.entries(radius).map(([n, px]) => [`--r-${n}`, `${px}px`])),
  "--ease": motion.ease,
  "--t-fast": `${motion.fast}ms`,
  "--t-base": `${motion.base}ms`,
  "--t-sheet": `${motion.sheet}ms`,
});

const accentNames = Object.keys(accents) as AccentName[];
const systemDark = "@media (prefers-color-scheme: dark)";

export const toCss = () =>
  [
    `:root { ${scales} ${modeVars("light")} ${accentVars("spruce", "light")} }`,
    `:root[data-mode="light"] { ${modeVars("light")} }`,
    `:root[data-mode="dark"] { ${modeVars("dark")} }`,
    `${systemDark} { :root:not([data-mode]) { ${modeVars("dark")} } }`,
    ...accentNames.map((n) => `:root[data-accent="${n}"] { ${accentVars(n, "light")} }`),
    ...accentNames.map((n) => `:root[data-mode="dark"][data-accent="${n}"] { ${accentVars(n, "dark")} }`),
    `${systemDark} { ${accentNames.map((n) => `:root:not([data-mode])[data-accent="${n}"] { ${accentVars(n, "dark")} }`).join(" ")} }`,
    "",
  ].join("\n");
