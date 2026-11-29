import { accents, modes, radius, space } from "./tokens";

const modeVars = (mode: keyof typeof modes) => {
  const m = modes[mode];
  return `--bg: ${m.background}; --surface: ${m.surface}; --text: ${m.text}; --text-secondary: ${m.textSecondary}; --separator: ${m.separator}; --shadow-card: ${m.shadow};`;
};

export const toCss = () =>
  [
    `:root { ${Object.entries(accents)
      .map(([name, a]) => `--swatch-${name}: linear-gradient(135deg, ${a.from}, ${a.to});`)
      .join(" ")} ${Object.entries(radius)
      .map(([name, px]) => `--radius-${name}: ${px}px;`)
      .join(" ")} ${[1, 2, 3, 4].map((n) => `--space-${n}: ${n * space}px;`).join(" ")} }`,
    `:root, :root[data-theme="light"] { ${modeVars("light")} }`,
    `:root[data-theme="dark"] { ${modeVars("dark")} }`,
    `@media (prefers-color-scheme: dark) { :root:not([data-theme]) { ${modeVars("dark")} } }`,
    ...Object.entries(accents).map(
      ([name, a]) =>
        `:root[data-accent="${name}"] { --accent-from: ${a.from}; --accent-to: ${a.to}; --on-accent: ${a.onAccent}; }`,
    ),
    `:root:not([data-accent]) { --accent-from: ${accents.ember.from}; --accent-to: ${accents.ember.to}; --on-accent: ${accents.ember.onAccent}; }`,
    "",
  ].join("\n");
