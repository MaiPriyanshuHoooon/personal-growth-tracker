import html from "../../index.html?raw";
import { afterEach, describe, expect, it, vi } from "vitest";
import { applyTheme, defaultTheme, loadTheme } from "./theme";

const accents = ["azure", "spruce", "ember", "violet", "crimson"] as const;

afterEach(() => {
  document.documentElement.removeAttribute("data-mode");
  document.documentElement.removeAttribute("data-accent");
});

describe("defaultTheme", () => {
  it("is system mode with spruce", () => {
    expect(defaultTheme).toEqual({ mode: "system", accent: "spruce" });
  });
});

describe("applyTheme", () => {
  it.each(["light", "dark"] as const)("sets data-mode=%s on documentElement by default", (mode) => {
    applyTheme({ mode, accent: "azure" });
    expect(document.documentElement.getAttribute("data-mode")).toBe(mode);
  });

  it.each(accents)("sets data-accent=%s", (accent) => {
    applyTheme({ mode: "light", accent });
    expect(document.documentElement.getAttribute("data-accent")).toBe(accent);
  });

  it.each(["light", "dark"] as const)("removes data-mode=%s for system mode and keeps the accent", (previous) => {
    document.documentElement.setAttribute("data-mode", previous);
    applyTheme({ mode: "system", accent: "violet" });
    expect(document.documentElement.hasAttribute("data-mode")).toBe(false);
    expect(document.documentElement.getAttribute("data-accent")).toBe("violet");
  });

  it("does not write the legacy data-theme attribute", () => {
    applyTheme({ mode: "dark", accent: "ember" });
    expect(document.documentElement.hasAttribute("data-theme")).toBe(false);
  });

  it("writes to the given root instead of documentElement", () => {
    const root = document.createElement("div");
    applyTheme({ mode: "dark", accent: "crimson" }, root);
    expect(root.getAttribute("data-mode")).toBe("dark");
    expect(root.getAttribute("data-accent")).toBe("crimson");
    expect(document.documentElement.hasAttribute("data-mode")).toBe(false);
    expect(document.documentElement.hasAttribute("data-accent")).toBe(false);
  });
});

const stubStorage = (read: () => string | null) =>
  vi.stubGlobal("localStorage", { getItem: read, setItem: () => undefined });

const storedCases = [
  ["corrupt JSON", () => "{not json", "system", "spruce"],
  ["invalid accent", () => JSON.stringify({ mode: "dark", accent: "<script>" }), "dark", "spruce"],
  ["prototype key as accent", () => JSON.stringify({ mode: "light", accent: "constructor" }), "light", "spruce"],
  ["removed paper theme as accent", () => JSON.stringify({ mode: "dark", accent: "paper" }), "dark", "spruce"],
  ["invalid mode", () => JSON.stringify({ mode: "sepia", accent: "violet" }), "system", "violet"],
  ["null payload", () => "null", "system", "spruce"],
  ["array payload", () => "[]", "system", "spruce"],
  ["getItem throwing", () => { throw new Error("denied"); }, "system", "spruce"],
  ["valid light", () => JSON.stringify({ mode: "light", accent: "ember" }), "light", "ember"],
  ["valid dark", () => JSON.stringify({ mode: "dark", accent: "spruce" }), "dark", "spruce"],
  ["valid system", () => JSON.stringify({ mode: "system", accent: "crimson" }), "system", "crimson"],
] as const;

describe("loadTheme", () => {
  afterEach(() => vi.unstubAllGlobals());

  it.each(storedCases)("%s", (_name, read, mode, accent) => {
    stubStorage(read);
    expect(loadTheme()).toEqual({ mode, accent });
  });

  it("falls back to defaultTheme with empty storage", () => {
    stubStorage(() => null);
    expect(loadTheme()).toEqual(defaultTheme);
  });
});

describe("index.html inline theme script", () => {
  const script = html.match(/<script>([\s\S]*?)<\/script>/)?.[1] ?? "";

  it.each(storedCases)("%s", (_name, read, mode, accent) => {
    const root = document.createElement("html");
    root.setAttribute("data-mode", "dark");
    new Function("localStorage", "document", script)({ getItem: read }, { documentElement: root });
    expect(root.getAttribute("data-accent")).toBe(accent);
    expect(root.getAttribute("data-mode")).toBe(mode === "system" ? null : mode);
    expect(root.hasAttribute("data-theme")).toBe(false);
  });
});
