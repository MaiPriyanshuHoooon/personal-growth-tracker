export type Mode = "system" | "light" | "dark";
export type Accent = "ember" | "spruce" | "crimson" | "violet" | "azure";
export type Theme = { mode: Mode; accent: Accent };

export const modes: readonly Mode[] = ["system", "light", "dark"];
export const accentNames: readonly Accent[] = ["ember", "spruce", "crimson", "violet", "azure"];
export const defaultTheme: Theme = { mode: "system", accent: "ember" };
const storageKey = "pgt-theme";

export const resolveMode = (mode: Mode, systemPrefersDark: boolean): "light" | "dark" =>
  mode === "system" ? (systemPrefersDark ? "dark" : "light") : mode;

export const applyTheme = ({ mode, accent }: Theme, root: HTMLElement = document.documentElement) => {
  if (mode === "system") root.removeAttribute("data-theme");
  else root.setAttribute("data-theme", mode);
  root.setAttribute("data-accent", accent);
};

export const loadTheme = (): Theme => {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) ?? "null") as Partial<Theme> | null;
    return {
      mode: modes.find((m) => m === saved?.mode) ?? defaultTheme.mode,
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
