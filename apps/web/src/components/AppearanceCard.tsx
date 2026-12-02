import { useState } from "react";
import { motion } from "motion/react";
import { GlassCard } from "./GlassCard";
import { LiquidGlass } from "./LiquidGlass";
import { snappy } from "../lib/motion";
import {
  accentNames,
  applyTheme,
  loadTheme,
  lookNames,
  roomLooks,
  motionPreferences,
  saveTheme,
  sceneNames,
  type Accent,
  type Look,
  type Motion,
  type Scene,
  type Theme,
} from "../lib/theme";

const lookLabels: Record<Look, string> = {
  system: "System",
  graphite: "Graphite",
  casefile: "Case File",
  spruce: "Spruce",
  ember: "Ember",
  violet: "Violet",
  crimson: "Crimson",
};
const swatchOf = (look: Look) => (roomLooks.includes(look) ? `--swatch-room-${look}` : look === "system" ? "--swatch-graphite" : `--swatch-${look}`);
const sceneLabels: Record<Scene, string> = {
  calm: "Calm",
  seasonal: "Seasonal",
  winter: "Winter",
  autumn: "Autumn",
  spring: "Spring",
  monsoon: "Monsoon",
  ocean: "Ocean",
  aurora: "Aurora",
  cosmos: "Cosmos",
};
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
    <GlassCard className="stack-lg">
      <h2 className="t-headline">Appearance</h2>

      <div role="radiogroup" aria-label="Theme" className="looks">
        {lookNames.map((look) => (
          <label key={look} className="look">
            <input type="radio" name="look" className="sr-only" checked={theme.look === look} readOnly onClick={() => choose({ ...theme, look })} />
            <span aria-hidden="true" className={`look-preview${look === "system" ? " look-system" : ""}`} style={{ background: `var(${swatchOf(look)})` }}>
              <span className="look-card" />
              <span className="look-dot" style={{ background: `var(${swatchOf(look)})` }} />
              <span className="look-check">✓</span>
            </span>
            <span className="look-name t-footnote">{lookLabels[look]}</span>
          </label>
        ))}
      </div>
      <div role="radiogroup" aria-label="Scene" className="looks">
        {sceneNames.map((scene) => (
          <label key={scene} className="look">
            <input type="radio" name="scene" className="sr-only" checked={theme.scene === scene} onChange={() => choose({ ...theme, scene })} />
            <span aria-hidden="true" className="look-preview scene-swatch" style={{ background: `var(--scene-swatch-${scene})` }} />
            <span className="look-name t-footnote">{sceneLabels[scene]}</span>
          </label>
        ))}
      </div>
      <Segmented name="motion" legend="Motion" options={motionPreferences} labels={motionLabels} value={theme.motion} onChoose={(motion) => choose({ ...theme, motion })} />

      {!roomLooks.includes(theme.look) && (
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
      )}
    </GlassCard>
  );
};
