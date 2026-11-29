import { afterEach, describe, expect, it } from "vitest";
import { applyTheme, resolveMode } from "./theme";

const accents = ["ember", "spruce", "crimson", "violet", "azure"] as const;

afterEach(() => {
  document.documentElement.removeAttribute("data-theme");
  document.documentElement.removeAttribute("data-accent");
});

describe("resolveMode", () => {
  it.each([
    ["system", true, "dark"],
    ["system", false, "light"],
    ["light", true, "light"],
    ["light", false, "light"],
    ["dark", true, "dark"],
    ["dark", false, "dark"],
  ] as const)("%s with systemPrefersDark=%s is %s", (pref, systemPrefersDark, expected) => {
    expect(resolveMode(pref, systemPrefersDark)).toBe(expected);
  });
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
