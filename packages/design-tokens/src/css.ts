import { accents, modes } from "./tokens";

const modeVars = (mode: keyof typeof modes) => {
  const m = modes[mode];
  return `--bg: ${m.background}; --surface: ${m.surface}; --text: ${m.text}; --text-secondary: ${m.textSecondary}; --separator: ${m.separator};`;
};

export const toCss = () =>
  [
    `:root { ${Object.entries(accents)
      .map(([name, a]) => `--swatch-${name}-from: ${a.from}; --swatch-${name}-to: ${a.to};`)
      .join(" ")} --radius-sm: 12px; --radius-md: 16px; --radius-lg: 20px; --space-1: 8px; --space-2: 16px; --space-3: 24px; --space-4: 32px; }`,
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
