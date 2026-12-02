import html from "../../index.html?raw";
import { afterEach, describe, expect, it, vi } from "vitest";
import { applyTheme, defaultTheme, lookNames, loadTheme, motionPreferences, sceneNames } from "./theme";

const accents = ["azure", "spruce", "ember", "violet", "crimson"] as const;
const scenes = ["calm", "autumn", "spring", "ocean", "aurora"] as const;
const removedScenes = ["seasonal", "winter", "monsoon", "cosmos", "seasons"] as const;
const motions = ["full", "reduced", "off"] as const;
const looks = ["system", "graphite", "casefile", "spruce", "ember", "violet", "crimson"] as const;
const base = { look: "casefile", accent: "azure", scene: "calm", motion: "full" } as const;

const lookAttributes = [
  ["system", null, null],
  ["graphite", "dark", null],
  ["casefile", "light", null],
  ["spruce", "dark", "spruce"],
  ["ember", "dark", "ember"],
  ["violet", "dark", "violet"],
  ["crimson", "dark", "crimson"],
] as const;

const lookOf = Object.fromEntries(lookAttributes.map(([look, mode, room]) => [look, { mode, room }]));

const themeAttributes = ["data-mode", "data-room", "data-accent", "data-scene", "data-motion"];

afterEach(() => {
  themeAttributes.forEach((name) => document.documentElement.removeAttribute(name));
});

describe("defaultTheme", () => {
  it("is the violet room with spruce accent, the calm scene and full motion", () => {
    expect(defaultTheme).toEqual({ look: "violet", accent: "spruce", scene: "calm", motion: "full" });
  });

  it.each([
    ["lookNames", () => lookNames, looks],
    ["sceneNames", () => sceneNames, scenes],
    ["motionPreferences", () => motionPreferences, motions],
  ] as const)("%s lists %j", (_name, actual, expected) => {
    expect(actual()).toEqual(expected);
  });
});

describe("applyTheme", () => {
  it.each(lookAttributes)("look %s sets data-mode=%s and data-room=%s", (look, mode, room) => {
    applyTheme({ ...base, look });
    expect(document.documentElement.getAttribute("data-mode")).toBe(mode);
    expect(document.documentElement.getAttribute("data-room")).toBe(room);
  });

  it.each(lookAttributes.flatMap(([previous]) => lookAttributes.map(([look, mode, room]) => [previous, look, mode, room] as const)))(
    "switching from %s to %s leaves data-mode=%s and data-room=%s",
    (previous, look, mode, room) => {
      applyTheme({ ...base, look: previous });
      applyTheme({ ...base, look });
      expect(document.documentElement.getAttribute("data-mode")).toBe(mode);
      expect(document.documentElement.getAttribute("data-room")).toBe(room);
    },
  );

  it.each(looks)("look %s still sets data-accent", (look) => {
    applyTheme({ ...base, look, accent: "ember" });
    expect(document.documentElement.getAttribute("data-accent")).toBe("ember");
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

  it("does not write the legacy data-theme attribute", () => {
    applyTheme({ ...base, look: "graphite", accent: "ember" });
    expect(document.documentElement.hasAttribute("data-theme")).toBe(false);
  });

  it("writes to the given root instead of documentElement", () => {
    const root = document.createElement("div");
    applyTheme({ look: "crimson", accent: "crimson", scene: "ocean", motion: "off" }, root);
    expect(root.getAttribute("data-mode")).toBe("dark");
    expect(root.getAttribute("data-room")).toBe("crimson");
    expect(root.getAttribute("data-accent")).toBe("crimson");
    expect(root.getAttribute("data-scene")).toBe("ocean");
    expect(root.getAttribute("data-motion")).toBe("off");
    themeAttributes.forEach((name) => expect(document.documentElement.hasAttribute(name)).toBe(false));
  });
});

const stubStorage = (read: () => string | null) =>
  vi.stubGlobal("localStorage", { getItem: read, setItem: () => undefined });

const stored = (value: unknown) => () => JSON.stringify(value);

const storedCases = [
  ["corrupt JSON", () => "{not json", "violet", "spruce", "calm", "full"],
  ["null payload", () => "null", "violet", "spruce", "calm", "full"],
  ["array payload", () => "[]", "violet", "spruce", "calm", "full"],
  ["empty object", stored({}), "violet", "spruce", "calm", "full"],
  ["getItem throwing", () => { throw new Error("denied"); }, "violet", "spruce", "calm", "full"],
  ["old mode light migrates to casefile", stored({ mode: "light", accent: "ember" }), "casefile", "ember", "calm", "full"],
  ["old mode dark migrates to graphite", stored({ mode: "dark", accent: "spruce" }), "graphite", "spruce", "calm", "full"],
  ["old mode system migrates to system", stored({ mode: "system", accent: "crimson" }), "system", "crimson", "calm", "full"],
  ["old invalid mode falls back to violet", stored({ mode: "sepia", accent: "violet" }), "violet", "violet", "calm", "full"],
  ["old prototype key as mode", stored({ mode: "constructor" }), "violet", "spruce", "calm", "full"],
  ["look wins over old mode", stored({ look: "ember", mode: "light" }), "ember", "spruce", "calm", "full"],
  ["invalid look ignores old mode", stored({ look: "sepia", mode: "dark" }), "violet", "spruce", "calm", "full"],
  ["old mode name as look", stored({ look: "light" }), "violet", "spruce", "calm", "full"],
  ["markup as look", stored({ look: "<script>" }), "violet", "spruce", "calm", "full"],
  ["prototype key as look", stored({ look: "__proto__" }), "violet", "spruce", "calm", "full"],
  ["non-string look", stored({ look: 3 }), "violet", "spruce", "calm", "full"],
  ["invalid accent", stored({ look: "graphite", accent: "<script>" }), "graphite", "spruce", "calm", "full"],
  ["prototype key as accent", stored({ look: "casefile", accent: "constructor" }), "casefile", "spruce", "calm", "full"],
  ["removed paper theme as accent", stored({ look: "graphite", accent: "paper" }), "graphite", "spruce", "calm", "full"],
  ["invalid scene", stored({ look: "graphite", accent: "azure", scene: "matrix", motion: "off" }), "graphite", "azure", "calm", "off"],
  ["markup as scene", stored({ look: "graphite", accent: "azure", scene: "<img>", motion: "reduced" }), "graphite", "azure", "calm", "reduced"],
  ["prototype key as scene", stored({ look: "casefile", accent: "violet", scene: "__proto__" }), "casefile", "violet", "calm", "full"],
  ["non-string scene", stored({ look: "casefile", accent: "violet", scene: 3 }), "casefile", "violet", "calm", "full"],
  ["invalid motion", stored({ look: "casefile", accent: "ember", scene: "autumn", motion: "fast" }), "casefile", "ember", "autumn", "full"],
  ["prototype key as motion", stored({ look: "casefile", accent: "ember", scene: "ocean", motion: "constructor" }), "casefile", "ember", "ocean", "full"],
  ...looks.map((look) => [`valid look ${look}`, stored({ look, accent: "azure", scene: "aurora", motion: "reduced" }), look, "azure", "aurora", "reduced"] as const),
  ...scenes.map((scene) => [`valid scene ${scene}`, stored({ look: "spruce", accent: "spruce", scene, motion: "off" }), "spruce", "spruce", scene, "off"] as const),
  ...removedScenes.map((scene) => [`removed scene ${scene} migrates to calm`, stored({ look: "spruce", accent: "spruce", scene, motion: "off" }), "spruce", "spruce", "calm", "off"] as const),
  ["old seasons with reduced motion migrates to calm", stored({ look: "graphite", accent: "azure", scene: "seasons", motion: "reduced" }), "graphite", "azure", "calm", "reduced"],
  ["valid ocean", stored({ look: "crimson", accent: "crimson", scene: "ocean", motion: "full" }), "crimson", "crimson", "ocean", "full"],
] as const;

describe("loadTheme", () => {
  afterEach(() => vi.unstubAllGlobals());

  it.each(storedCases)("%s", (_name, read, look, accent, scene, motion) => {
    stubStorage(read);
    expect(loadTheme()).toEqual({ look, accent, scene, motion });
  });

  it("falls back to defaultTheme with empty storage", () => {
    stubStorage(() => null);
    expect(loadTheme()).toEqual(defaultTheme);
  });
});

describe("index.html inline theme script", () => {
  const script = html.match(/<script>([\s\S]*?)<\/script>/)?.[1] ?? "";

  it.each(storedCases)("%s", (_name, read, look, accent, scene, motion) => {
    const root = document.createElement("html");
    root.setAttribute("data-mode", "light");
    root.setAttribute("data-room", "ember");
    new Function("localStorage", "document", script)({ getItem: read }, { documentElement: root });
    expect(root.getAttribute("data-mode")).toBe(lookOf[look]?.mode);
    expect(root.getAttribute("data-room")).toBe(lookOf[look]?.room);
    expect(root.getAttribute("data-accent")).toBe(accent);
    expect(root.getAttribute("data-scene")).toBe(scene);
    expect(root.getAttribute("data-motion")).toBe(motion);
    expect(root.hasAttribute("data-theme")).toBe(false);
  });

  it.each(removedScenes.filter((scene) => scene !== "seasons"))("no longer lists the removed %s scene", (scene) => {
    expect(script).not.toMatch(new RegExp(`["']${scene}["']`));
  });

  it.each(storedCases)("matches applyTheme for %s", (_name, read) => {
    stubStorage(read);
    const expected = document.createElement("html");
    applyTheme(loadTheme(), expected);
    vi.unstubAllGlobals();
    const actual = document.createElement("html");
    new Function("localStorage", "document", script)({ getItem: read }, { documentElement: actual });
    themeAttributes.forEach((name) => expect(actual.getAttribute(name)).toBe(expected.getAttribute(name)));
  });
});
