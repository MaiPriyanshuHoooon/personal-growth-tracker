import { useState } from "react";
import { motion } from "motion/react";
import { GlassCard } from "./GlassCard";
import { LiquidGlass } from "./LiquidGlass";
import { snappy } from "../lib/motion";
import { accentNames, applyTheme, loadTheme, modePreferences, saveTheme, type Accent, type Mode, type Theme } from "../lib/theme";

const modeLabels: Record<Mode, string> = { system: "System", light: "Light", dark: "Dark" };
const accentLabels: Record<Accent, string> = {
  azure: "Azure",
  spruce: "Spruce",
  ember: "Ember",
  violet: "Violet",
  crimson: "Crimson",
};

export const AppearanceCard = () => {
  const [theme, setTheme] = useState<Theme>(loadTheme);

  const choose = (next: Theme) => {
    setTheme(next);
    applyTheme(next);
    saveTheme(next);
  };

  return (
    <GlassCard className="span-2 stack-lg">
      <h2 className="t-headline">Appearance</h2>

      <LiquidGlass as="fieldset" size="sm" refract className="seg">
        <legend className="sr-only">Appearance</legend>
        {modePreferences.map((mode) => (
          <label key={mode} className="seg-opt">
            <input
              type="radio"
              name="mode"
              className="sr-only"
              checked={theme.mode === mode}
              onChange={() => choose({ ...theme, mode })}
            />
            {theme.mode === mode && <motion.span layoutId="mode-pill" transition={snappy} aria-hidden="true" className="pill" />}
            <span className="seg-label">{modeLabels[mode]}</span>
          </label>
        ))}
      </LiquidGlass>

      <fieldset className="swatches">
        <legend className="sr-only">Accent</legend>
        {accentNames.map((accent) => (
          <label key={accent} className="swatch">
            <input
              type="radio"
              name="accent"
              className="sr-only"
              checked={theme.accent === accent}
              onChange={() => choose({ ...theme, accent })}
            />
            <span aria-hidden="true" className="swatch-dot" style={{ background: `var(--swatch-${accent})` }} />
            <span className="swatch-name t-footnote">{accentLabels[accent]}</span>
          </label>
        ))}
      </fieldset>
    </GlassCard>
  );
};
