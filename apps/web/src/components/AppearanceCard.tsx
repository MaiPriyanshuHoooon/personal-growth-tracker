import { useState } from "react";
import { GlassCard } from "./GlassCard";
import { accentNames, applyTheme, loadTheme, modes, saveTheme, type Accent, type Mode, type Theme } from "../lib/theme";

const modeLabels: Record<Mode, string> = { system: "System", light: "Light", dark: "Dark" };
const accentLabels: Record<Accent, string> = {
  ember: "Ember",
  spruce: "Spruce",
  crimson: "Crimson",
  violet: "Violet",
  azure: "Azure",
};
const swatch = (accent: Accent) =>
  `linear-gradient(135deg, var(--swatch-${accent}-from), var(--swatch-${accent}-to))`;

export const AppearanceCard = () => {
  const [theme, setTheme] = useState<Theme>(loadTheme);

  const choose = (next: Theme) => {
    setTheme(next);
    applyTheme(next);
    saveTheme(next);
  };

  return (
    <GlassCard className="flex flex-col gap-6">
      <h2 className="text-[20px] font-semibold tracking-tight">Appearance</h2>

      <div role="radiogroup" aria-label="Mode" className="grid grid-cols-3 gap-1 rounded-[var(--radius-md)] bg-bg p-1">
        {modes.map((mode) => (
          <label
            key={mode}
            className="flex min-h-11 cursor-pointer items-center justify-center rounded-[var(--radius-sm)] text-[15px] font-medium has-checked:btn-accent has-focus-visible:outline-2 has-focus-visible:outline-offset-2"
          >
            <input
              type="radio"
              name="mode"
              className="sr-only"
              checked={theme.mode === mode}
              onChange={() => choose({ ...theme, mode })}
            />
            {modeLabels[mode]}
          </label>
        ))}
      </div>

      <div role="radiogroup" aria-label="Accent" className="grid grid-cols-5 gap-2">
        {accentNames.map((accent) => (
          <label
            key={accent}
            className="flex min-h-11 cursor-pointer flex-col items-center gap-1 text-[13px] has-focus-visible:outline-2 has-focus-visible:outline-offset-2"
          >
            <input
              type="radio"
              name="accent"
              className="peer sr-only"
              checked={theme.accent === accent}
              onChange={() => choose({ ...theme, accent })}
            />
            <span
              aria-hidden="true"
              style={{ background: swatch(accent) }}
              className="size-10 rounded-full ring-2 ring-transparent ring-offset-2 ring-offset-surface peer-checked:ring-ink"
            />
            <span className="text-ink-secondary peer-checked:font-semibold peer-checked:text-ink">
              {accentLabels[accent]}
            </span>
          </label>
        ))}
      </div>
    </GlassCard>
  );
};
