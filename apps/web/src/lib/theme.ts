import { accents } from "@pgt/design-tokens";

export type Mode = "system" | "light" | "dark";
export type Accent = keyof typeof accents;
export type Theme = { mode: Mode; accent: Accent };

export const modePreferences: readonly Mode[] = ["system", "light", "dark"];
export const accentNames = Object.keys(accents) as Accent[];
export const defaultTheme: Theme = { mode: "system", accent: "ember" };
const storageKey = "pgt-theme";

export const applyTheme = ({ mode, accent }: Theme, root: HTMLElement = document.documentElement) => {
  if (mode === "system") root.removeAttribute("data-theme");
  else root.setAttribute("data-theme", mode);
  root.setAttribute("data-accent", accent);
};

export const loadTheme = (): Theme => {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) ?? "null") as Partial<Theme> | null;
    return {
      mode: modePreferences.find((m) => m === saved?.mode) ?? defaultTheme.mode,
      accent: accentNames.find((a) => a === saved?.accent) ?? defaultTheme.accent,
    };
  } catch {
    return defaultTheme;
  }
};

export const saveTheme = (theme: Theme) => {
  try {
    localStorage.setItem(storageKey, JSON.stringify(theme));
  } catch {
    return;
  }
};
