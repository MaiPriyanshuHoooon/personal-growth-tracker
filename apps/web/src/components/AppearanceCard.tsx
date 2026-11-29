import { useState } from "react";
import { GlassCard } from "./GlassCard";
import { accentNames, applyTheme, loadTheme, modePreferences, saveTheme, type Accent, type Mode, type Theme } from "../lib/theme";

const modeLabels: Record<Mode, string> = { system: "System", light: "Light", dark: "Dark" };
const accentLabels: Record<Accent, string> = {
  ember: "Ember",
  spruce: "Spruce",
  crimson: "Crimson",
  violet: "Violet",
  azure: "Azure",
};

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

      <fieldset className="grid grid-cols-3 gap-1 rounded-group bg-bg p-1">
        <legend className="sr-only">Mode</legend>
        {modePreferences.map((mode) => (
          <label
            key={mode}
            className="flex min-h-11 cursor-pointer items-center justify-center rounded-control text-[15px] font-medium has-checked:btn-accent has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ink"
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
      </fieldset>

      <fieldset className="grid grid-cols-5 gap-2">
        <legend className="sr-only">Accent</legend>
        {accentNames.map((accent) => (
          <label
            key={accent}
            className="flex min-h-11 cursor-pointer flex-col items-center gap-1 text-[13px] has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ink"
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
              style={{ background: `var(--swatch-${accent})` }}
              className="size-10 rounded-full ring-2 ring-transparent ring-offset-2 ring-offset-surface peer-checked:ring-ink"
            />
            <span className="text-ink-secondary peer-checked:font-semibold peer-checked:text-ink">
              {accentLabels[accent]}
            </span>
          </label>
        ))}
      </fieldset>
    </GlassCard>
  );
};
