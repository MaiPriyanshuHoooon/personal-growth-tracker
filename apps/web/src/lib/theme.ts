import { accents } from "@pgt/design-tokens";

export const lookNames = ["system", "graphite", "casefile", "spruce", "ember", "violet", "crimson"] as const;
export type Look = (typeof lookNames)[number];
const lookAttributes: Record<Look, { mode: "dark" | "light" | null; room: string | null }> = {
  system: { mode: null, room: null },
  graphite: { mode: "dark", room: null },
  casefile: { mode: "light", room: null },
  spruce: { mode: "dark", room: "spruce" },
  ember: { mode: "dark", room: "ember" },
  violet: { mode: "dark", room: "violet" },
  crimson: { mode: "dark", room: "crimson" },
};
const migratedModes: Record<string, Look> = { light: "casefile", dark: "graphite", system: "system" };
export const roomLooks: readonly Look[] = lookNames.filter((look) => lookAttributes[look].room);
export type Accent = keyof typeof accents;
export const sceneNames = ["calm", "seasonal", "winter", "autumn", "spring", "monsoon", "ocean", "aurora", "cosmos"] as const;
export const motionPreferences = ["full", "reduced", "off"] as const;
export type Scene = (typeof sceneNames)[number];
export type Motion = (typeof motionPreferences)[number];
export type Theme = { look: Look; accent: Accent; scene: Scene; motion: Motion };

export const accentNames = Object.keys(accents) as Accent[];
export const defaultTheme: Theme = { look: "violet", accent: "spruce", scene: "calm", motion: "full" };
const storageKey = "pgt-theme";

const setOrRemove = (root: HTMLElement, name: string, value: string | null) =>
  value ? root.setAttribute(name, value) : root.removeAttribute(name);

export const applyTheme = ({ look, accent, scene, motion }: Theme, root: HTMLElement = document.documentElement) => {
  setOrRemove(root, "data-mode", lookAttributes[look].mode);
  setOrRemove(root, "data-room", lookAttributes[look].room);
  root.setAttribute("data-accent", accent);
  root.setAttribute("data-scene", scene);
  root.setAttribute("data-motion", motion);
};

const savedLook = (saved: { look?: unknown; mode?: unknown } | null): Look => {
  const direct = lookNames.find((l) => l === saved?.look);
  if (direct) return direct;
  if (saved?.look !== undefined) return defaultTheme.look;
  const mode = typeof saved?.mode === "string" && Object.hasOwn(migratedModes, saved.mode) ? migratedModes[saved.mode] : undefined;
  return mode ?? defaultTheme.look;
};

const savedScene = (value: unknown): Scene => (value === "seasons" ? "seasonal" : (sceneNames.find((n) => n === value) ?? defaultTheme.scene));

export const loadTheme = (): Theme => {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) ?? "null") as Partial<Record<keyof Theme | "mode", unknown>> | null;
    return {
      look: savedLook(saved),
      accent: accentNames.find((a) => a === saved?.accent) ?? defaultTheme.accent,
      scene: savedScene(saved?.scene),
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
