import html from "../../index.html?raw";
import { afterEach, describe, expect, it, vi } from "vitest";
import { applyTheme, defaultTheme, lookNames, loadTheme, motionPreferences, sceneNames } from "./theme";

const scenes = ["calm", "autumn", "ocean", "aurora", "sakura"] as const;
const removedScenes = ["seasonal", "winter", "monsoon", "cosmos", "seasons", "spring"] as const;
const motions = ["full", "reduced", "off"] as const;
const looks = ["system", "graphite", "casefile", "spruce", "ember", "violet", "crimson"] as const;
const base = { look: "casefile", scene: "calm", motion: "full" } as const;

const lookAttributes = [
  ["system", null, null, "mono"],
  ["graphite", "dark", null, "mono"],
  ["casefile", "light", null, "mono"],
  ["spruce", "dark", "spruce", "spruce"],
  ["ember", "dark", "ember", "ember"],
  ["violet", "dark", "violet", "violet"],
  ["crimson", "dark", "crimson", "crimson"],
] as const;

const lookOf = Object.fromEntries(lookAttributes.map(([look, mode, room, accent]) => [look, { mode, room, accent }]));

const themeAttributes = ["data-mode", "data-room", "data-accent", "data-scene", "data-motion"];

afterEach(() => {
  themeAttributes.forEach((name) => document.documentElement.removeAttribute(name));
});

describe("defaultTheme", () => {
  it("is the crimson room, the autumn scene and full motion", () => {
    expect(defaultTheme).toEqual({ look: "crimson", scene: "autumn", motion: "full" });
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

  it.each(lookAttributes.map(([look, , , accent]) => [look, accent] as const))("look %s sets data-accent=%s", (look, accent) => {
    applyTheme({ ...base, look });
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
    applyTheme({ ...base, look: "graphite" });
    expect(document.documentElement.hasAttribute("data-theme")).toBe(false);
  });

  it("writes to the given root instead of documentElement", () => {
    const root = document.createElement("div");
    applyTheme({ look: "crimson", scene: "ocean", motion: "off" }, root);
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
  ["corrupt JSON", () => "{not json", "crimson", "autumn", "full"],
  ["null payload", () => "null", "crimson", "autumn", "full"],
  ["array payload", () => "[]", "crimson", "autumn", "full"],
  ["empty object", stored({}), "crimson", "autumn", "full"],
  ["getItem throwing", () => { throw new Error("denied"); }, "crimson", "autumn", "full"],
  ["old mode light migrates to casefile", stored({ mode: "light", accent: "ember" }), "casefile", "autumn", "full"],
  ["old mode dark migrates to graphite", stored({ mode: "dark", accent: "spruce" }), "graphite", "autumn", "full"],
  ["old mode system migrates to system", stored({ mode: "system", accent: "crimson" }), "system", "autumn", "full"],
  ["old invalid mode falls back to crimson", stored({ mode: "sepia", accent: "violet" }), "crimson", "autumn", "full"],
  ["old prototype key as mode", stored({ mode: "constructor" }), "crimson", "autumn", "full"],
  ["look wins over old mode", stored({ look: "ember", mode: "light" }), "ember", "autumn", "full"],
  ["invalid look ignores old mode", stored({ look: "sepia", mode: "dark" }), "crimson", "autumn", "full"],
  ["old mode name as look", stored({ look: "light" }), "crimson", "autumn", "full"],
  ["markup as look", stored({ look: "<script>" }), "crimson", "autumn", "full"],
  ["prototype key as look", stored({ look: "__proto__" }), "crimson", "autumn", "full"],
  ["non-string look", stored({ look: 3 }), "crimson", "autumn", "full"],
  ["saved accent is ignored on graphite", stored({ look: "graphite", accent: "ember" }), "graphite", "autumn", "full"],
  ["saved accent is ignored on casefile", stored({ look: "casefile", accent: "azure" }), "casefile", "autumn", "full"],
  ["invalid scene", stored({ look: "graphite", scene: "matrix", motion: "off" }), "graphite", "autumn", "off"],
  ["markup as scene", stored({ look: "graphite", scene: "<img>", motion: "reduced" }), "graphite", "autumn", "reduced"],
  ["prototype key as scene", stored({ look: "casefile", scene: "__proto__" }), "casefile", "autumn", "full"],
  ["non-string scene", stored({ look: "casefile", scene: 3 }), "casefile", "autumn", "full"],
  ["invalid motion", stored({ look: "casefile", scene: "autumn", motion: "fast" }), "casefile", "autumn", "full"],
  ["prototype key as motion", stored({ look: "casefile", scene: "ocean", motion: "constructor" }), "casefile", "ocean", "full"],
  ...looks.map((look) => [`valid look ${look}`, stored({ look, scene: "aurora", motion: "reduced" }), look, "aurora", "reduced"] as const),
  ...scenes.map((scene) => [`valid scene ${scene}`, stored({ look: "spruce", scene, motion: "off" }), "spruce", scene, "off"] as const),
  ...removedScenes.map((scene) => [`removed scene ${scene} migrates to autumn`, stored({ look: "spruce", scene, motion: "off" }), "spruce", "autumn", "off"] as const),
  ["old seasons with reduced motion migrates to autumn", stored({ look: "graphite", scene: "seasons", motion: "reduced" }), "graphite", "autumn", "reduced"],
  ["valid ocean", stored({ look: "crimson", scene: "ocean", motion: "full" }), "crimson", "ocean", "full"],
] as const;

describe("loadTheme", () => {
  afterEach(() => vi.unstubAllGlobals());

  it.each(storedCases)("%s", (_name, read, look, scene, motion) => {
    stubStorage(read);
    expect(loadTheme()).toEqual({ look, scene, motion });
  });

  it("falls back to defaultTheme with empty storage", () => {
    stubStorage(() => null);
    expect(loadTheme()).toEqual(defaultTheme);
  });
});

describe("index.html inline theme script", () => {
  const script = html.match(/<script>([\s\S]*?)<\/script>/)?.[1] ?? "";

  it.each(storedCases)("%s", (_name, read, look, scene, motion) => {
    const root = document.createElement("html");
    root.setAttribute("data-mode", "light");
    root.setAttribute("data-room", "ember");
    new Function("localStorage", "document", script)({ getItem: read }, { documentElement: root });
    expect(root.getAttribute("data-mode")).toBe(lookOf[look]?.mode);
    expect(root.getAttribute("data-room")).toBe(lookOf[look]?.room);
    expect(root.getAttribute("data-accent")).toBe(lookOf[look]?.accent);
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
