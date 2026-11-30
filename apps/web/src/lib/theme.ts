import { accents } from "@pgt/design-tokens";

export type Mode = "system" | "light" | "dark";
export type Accent = keyof typeof accents;
export const sceneNames = ["calm", "seasons", "cosmos", "aurora", "ocean"] as const;
export const motionPreferences = ["full", "reduced", "off"] as const;
export type Scene = (typeof sceneNames)[number];
export type Motion = (typeof motionPreferences)[number];
export type Theme = { mode: Mode; accent: Accent; scene: Scene; motion: Motion };

export const modePreferences: readonly Mode[] = ["system", "light", "dark"];
export const accentNames = Object.keys(accents) as Accent[];
export const defaultTheme: Theme = { mode: "system", accent: "spruce", scene: "calm", motion: "full" };
const storageKey = "pgt-theme";

export const applyTheme = ({ mode, accent, scene, motion }: Theme, root: HTMLElement = document.documentElement) => {
  if (mode === "system") root.removeAttribute("data-mode");
  else root.setAttribute("data-mode", mode);
  root.setAttribute("data-accent", accent);
  root.setAttribute("data-scene", scene);
  root.setAttribute("data-motion", motion);
};

export const loadTheme = (): Theme => {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) ?? "null") as Partial<Theme> | null;
    return {
      mode: modePreferences.find((m) => m === saved?.mode) ?? defaultTheme.mode,
      accent: accentNames.find((a) => a === saved?.accent) ?? defaultTheme.accent,
      scene: sceneNames.find((n) => n === saved?.scene) ?? defaultTheme.scene,
      motion: motionPreferences.find((m) => m === saved?.motion) ?? defaultTheme.motion,
    };
  } catch {
    return defaultTheme;
  }
};

export const themeChangeEvent = "pgt-theme-change";

export const saveTheme = (theme: Theme) => {
  try {
    localStorage.setItem(storageKey, JSON.stringify(theme));
  } catch {
    void 0;
  }
  window.dispatchEvent(new CustomEvent<Theme>(themeChangeEvent, { detail: theme }));
};
