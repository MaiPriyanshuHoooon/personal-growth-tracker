import { vi } from "vitest";
import { applyTheme, defaultTheme, type Theme } from "./theme";

export const stubReducedMotion = (reduce: boolean) =>
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: reduce && query.includes("prefers-reduced-motion: reduce"),
    media: query,
    onchange: null,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    addListener: () => undefined,
    removeListener: () => undefined,
    dispatchEvent: () => false,
  }));

export const storeTheme = (overrides: Partial<Theme>) => {
  const theme = { ...defaultTheme, ...overrides };
  localStorage.setItem("pgt-theme", JSON.stringify(theme));
  applyTheme(theme);
};

export const resetDelight = () => {
  localStorage.clear();
  sessionStorage.clear();
  ["data-mode", "data-room", "data-accent", "data-scene", "data-motion"].forEach((name) => document.documentElement.removeAttribute(name));
};

const compositorOnly = new Set(["transform", "opacity", "will-change", "transform-origin", "translate", "rotate", "scale"]);

export const animatesOnlyTransformAndOpacity = (root: Element) =>
  [root, ...root.querySelectorAll("*")].every((element) =>
    Array.from((element as HTMLElement).style ?? []).every((property) => property.startsWith("--") || compositorOnly.has(property)),
  );
