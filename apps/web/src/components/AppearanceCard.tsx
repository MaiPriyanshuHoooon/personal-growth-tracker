import { useState } from "react";
import { motion } from "motion/react";
import { GlassCard } from "./GlassCard";
import { LiquidGlass } from "./LiquidGlass";
import { snappy } from "../lib/motion";
import {
  accentNames,
  applyTheme,
  loadTheme,
  modePreferences,
  motionPreferences,
  saveTheme,
  sceneNames,
  type Accent,
  type Mode,
  type Motion,
  type Scene,
  type Theme,
} from "../lib/theme";

const modeLabels: Record<Mode, string> = { system: "System", light: "Light", dark: "Dark" };
const sceneLabels: Record<Scene, string> = { calm: "Calm", seasons: "Seasons", cosmos: "Cosmos", aurora: "Aurora", ocean: "Ocean" };
const motionLabels: Record<Motion, string> = { full: "Full", reduced: "Reduced", off: "Off" };
const accentLabels: Record<Accent, string> = {
  azure: "Azure",
  spruce: "Spruce",
  ember: "Ember",
  violet: "Violet",
  crimson: "Crimson",
};

type SegmentedProps<T extends string> = {
  name: string;
  legend: string;
  options: readonly T[];
  labels: Record<T, string>;
  value: T;
  onChoose: (option: T) => void;
};

const Segmented = <T extends string>({ name, legend, options, labels, value, onChoose }: SegmentedProps<T>) => (
  <LiquidGlass as="fieldset" size="sm" refract className="seg">
    <legend className="sr-only">{legend}</legend>
    {options.map((option) => (
      <label key={option} className="seg-opt">
        <input type="radio" name={name} className="sr-only" checked={value === option} onChange={() => onChoose(option)} />
        {value === option && <motion.span layoutId={`${name}-pill`} transition={snappy} aria-hidden="true" className="pill" />}
        <span className="seg-label">{labels[option]}</span>
      </label>
    ))}
  </LiquidGlass>
);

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

      <Segmented name="mode" legend="Appearance" options={modePreferences} labels={modeLabels} value={theme.mode} onChoose={(mode) => choose({ ...theme, mode })} />
      <Segmented name="scene" legend="Scene" options={sceneNames} labels={sceneLabels} value={theme.scene} onChoose={(scene) => choose({ ...theme, scene })} />
      <Segmented name="motion" legend="Motion" options={motionPreferences} labels={motionLabels} value={theme.motion} onChoose={(motion) => choose({ ...theme, motion })} />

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
