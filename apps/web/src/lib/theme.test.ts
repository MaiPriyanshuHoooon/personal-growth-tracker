import html from "../../index.html?raw";
import { afterEach, describe, expect, it, vi } from "vitest";
import { applyTheme, defaultTheme, loadTheme } from "./theme";

const accents = ["ember", "spruce", "crimson", "violet", "azure"] as const;

afterEach(() => {
  document.documentElement.removeAttribute("data-theme");
  document.documentElement.removeAttribute("data-accent");
});

describe("applyTheme", () => {
  it.each(["light", "dark"] as const)("sets data-theme=%s on documentElement by default", (mode) => {
    applyTheme({ mode, accent: "ember" });
    expect(document.documentElement.getAttribute("data-theme")).toBe(mode);
  });

  it.each(accents)("sets data-accent=%s", (accent) => {
    applyTheme({ mode: "light", accent });
    expect(document.documentElement.getAttribute("data-accent")).toBe(accent);
  });

  it("removes data-theme for system mode and keeps the accent", () => {
    document.documentElement.setAttribute("data-theme", "dark");
    applyTheme({ mode: "system", accent: "violet" });
    expect(document.documentElement.hasAttribute("data-theme")).toBe(false);
    expect(document.documentElement.getAttribute("data-accent")).toBe("violet");
  });

  it("writes to the given root instead of documentElement", () => {
    const root = document.createElement("div");
    applyTheme({ mode: "dark", accent: "azure" }, root);
    expect(root.getAttribute("data-theme")).toBe("dark");
    expect(root.getAttribute("data-accent")).toBe("azure");
    expect(document.documentElement.hasAttribute("data-theme")).toBe(false);
  });
});

const stubStorage = (read: () => string | null) =>
  vi.stubGlobal("localStorage", { getItem: read, setItem: () => undefined });

const storedCases = [
  ["corrupt JSON", () => "{not json", "system", "ember"],
  ["invalid accent", () => JSON.stringify({ mode: "dark", accent: "<script>" }), "dark", "ember"],
  ["invalid mode", () => JSON.stringify({ mode: "sepia", accent: "azure" }), "system", "azure"],
  ["null payload", () => "null", "system", "ember"],
  ["getItem throwing", () => { throw new Error("denied"); }, "system", "ember"],
  ["valid values", () => JSON.stringify({ mode: "light", accent: "violet" }), "light", "violet"],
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
    new Function("localStorage", "document", script)({ getItem: read }, { documentElement: root });
    expect(root.getAttribute("data-accent")).toBe(accent);
    expect(root.getAttribute("data-theme")).toBe(mode === "system" ? null : mode);
  });
});
