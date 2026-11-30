import html from "../../index.html?raw";
import { afterEach, describe, expect, it, vi } from "vitest";
import { applyTheme, defaultTheme, loadTheme, motionPreferences, sceneNames } from "./theme";

const accents = ["azure", "spruce", "ember", "violet", "crimson"] as const;
const scenes = ["calm", "seasons", "cosmos", "aurora", "ocean"] as const;
const motions = ["full", "reduced", "off"] as const;
const base = { mode: "light", accent: "azure", scene: "calm", motion: "full" } as const;

afterEach(() => {
  document.documentElement.removeAttribute("data-mode");
  document.documentElement.removeAttribute("data-accent");
  document.documentElement.removeAttribute("data-scene");
  document.documentElement.removeAttribute("data-motion");
});

describe("defaultTheme", () => {
  it("is system mode with spruce, the calm scene and full motion", () => {
    expect(defaultTheme).toEqual({ mode: "system", accent: "spruce", scene: "calm", motion: "full" });
  });

  it.each([
    ["sceneNames", () => sceneNames, scenes],
    ["motionPreferences", () => motionPreferences, motions],
  ] as const)("%s lists %j", (_name, actual, expected) => {
    expect(actual()).toEqual(expected);
  });
});

describe("applyTheme", () => {
  it.each(["light", "dark"] as const)("sets data-mode=%s on documentElement by default", (mode) => {
    applyTheme({ ...base, mode });
    expect(document.documentElement.getAttribute("data-mode")).toBe(mode);
  });

  it.each(accents)("sets data-accent=%s", (accent) => {
    applyTheme({ ...base, accent });
    expect(document.documentElement.getAttribute("data-accent")).toBe(accent);
  });

  it.each(scenes)("sets data-scene=%s", (scene) => {
    applyTheme({ ...base, scene });
    expect(document.documentElement.getAttribute("data-scene")).toBe(scene);
  });

  it.each(motions)("sets data-motion=%s", (motion) => {
    applyTheme({ ...base, motion });
    expect(document.documentElement.getAttribute("data-motion")).toBe(motion);
  });

  it.each(["light", "dark"] as const)("removes data-mode=%s for system mode and keeps the accent", (previous) => {
    document.documentElement.setAttribute("data-mode", previous);
    applyTheme({ ...base, mode: "system", accent: "violet" });
    expect(document.documentElement.hasAttribute("data-mode")).toBe(false);
    expect(document.documentElement.getAttribute("data-accent")).toBe("violet");
  });

  it("does not write the legacy data-theme attribute", () => {
    applyTheme({ ...base, mode: "dark", accent: "ember" });
    expect(document.documentElement.hasAttribute("data-theme")).toBe(false);
  });

  it("writes to the given root instead of documentElement", () => {
    const root = document.createElement("div");
    applyTheme({ mode: "dark", accent: "crimson", scene: "ocean", motion: "off" }, root);
    expect(root.getAttribute("data-mode")).toBe("dark");
    expect(root.getAttribute("data-accent")).toBe("crimson");
    expect(root.getAttribute("data-scene")).toBe("ocean");
    expect(root.getAttribute("data-motion")).toBe("off");
    expect(document.documentElement.hasAttribute("data-mode")).toBe(false);
    expect(document.documentElement.hasAttribute("data-accent")).toBe(false);
    expect(document.documentElement.hasAttribute("data-scene")).toBe(false);
    expect(document.documentElement.hasAttribute("data-motion")).toBe(false);
  });
});

const stubStorage = (read: () => string | null) =>
  vi.stubGlobal("localStorage", { getItem: read, setItem: () => undefined });

const stored = (value: unknown) => () => JSON.stringify(value);

const storedCases = [
  ["corrupt JSON", () => "{not json", "system", "spruce", "calm", "full"],
  ["invalid accent", stored({ mode: "dark", accent: "<script>" }), "dark", "spruce", "calm", "full"],
  ["prototype key as accent", stored({ mode: "light", accent: "constructor" }), "light", "spruce", "calm", "full"],
  ["removed paper theme as accent", stored({ mode: "dark", accent: "paper" }), "dark", "spruce", "calm", "full"],
  ["invalid mode", stored({ mode: "sepia", accent: "violet" }), "system", "violet", "calm", "full"],
  ["null payload", () => "null", "system", "spruce", "calm", "full"],
  ["array payload", () => "[]", "system", "spruce", "calm", "full"],
  ["getItem throwing", () => { throw new Error("denied"); }, "system", "spruce", "calm", "full"],
  ["valid light", stored({ mode: "light", accent: "ember" }), "light", "ember", "calm", "full"],
  ["valid dark", stored({ mode: "dark", accent: "spruce" }), "dark", "spruce", "calm", "full"],
  ["valid system", stored({ mode: "system", accent: "crimson" }), "system", "crimson", "calm", "full"],
  ["invalid scene", stored({ mode: "dark", accent: "azure", scene: "matrix", motion: "off" }), "dark", "azure", "calm", "off"],
  ["markup as scene", stored({ mode: "dark", accent: "azure", scene: "<img>", motion: "reduced" }), "dark", "azure", "calm", "reduced"],
  ["prototype key as scene", stored({ mode: "light", accent: "violet", scene: "__proto__" }), "light", "violet", "calm", "full"],
  ["non-string scene", stored({ mode: "light", accent: "violet", scene: 3 }), "light", "violet", "calm", "full"],
  ["invalid motion", stored({ mode: "light", accent: "ember", scene: "cosmos", motion: "fast" }), "light", "ember", "cosmos", "full"],
  ["prototype key as motion", stored({ mode: "light", accent: "ember", scene: "ocean", motion: "constructor" }), "light", "ember", "ocean", "full"],
  ["valid seasons reduced", stored({ mode: "dark", accent: "spruce", scene: "seasons", motion: "reduced" }), "dark", "spruce", "seasons", "reduced"],
  ["valid cosmos off", stored({ mode: "system", accent: "violet", scene: "cosmos", motion: "off" }), "system", "violet", "cosmos", "off"],
  ["valid aurora full", stored({ mode: "light", accent: "azure", scene: "aurora", motion: "full" }), "light", "azure", "aurora", "full"],
  ["valid ocean", stored({ mode: "dark", accent: "crimson", scene: "ocean", motion: "full" }), "dark", "crimson", "ocean", "full"],
  ["valid calm", stored({ mode: "dark", accent: "crimson", scene: "calm", motion: "reduced" }), "dark", "crimson", "calm", "reduced"],
] as const;

describe("loadTheme", () => {
  afterEach(() => vi.unstubAllGlobals());

  it.each(storedCases)("%s", (_name, read, mode, accent, scene, motion) => {
    stubStorage(read);
    expect(loadTheme()).toEqual({ mode, accent, scene, motion });
  });

  it("falls back to defaultTheme with empty storage", () => {
    stubStorage(() => null);
    expect(loadTheme()).toEqual(defaultTheme);
  });
});

describe("index.html inline theme script", () => {
  const script = html.match(/<script>([\s\S]*?)<\/script>/)?.[1] ?? "";

  it.each(storedCases)("%s", (_name, read, mode, accent, scene, motion) => {
    const root = document.createElement("html");
    root.setAttribute("data-mode", "dark");
    new Function("localStorage", "document", script)({ getItem: read }, { documentElement: root });
    expect(root.getAttribute("data-accent")).toBe(accent);
    expect(root.getAttribute("data-mode")).toBe(mode === "system" ? null : mode);
    expect(root.getAttribute("data-scene")).toBe(scene);
    expect(root.getAttribute("data-motion")).toBe(motion);
    expect(root.hasAttribute("data-theme")).toBe(false);
  });
});
