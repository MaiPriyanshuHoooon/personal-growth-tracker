import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { AppearanceCard } from "./AppearanceCard";

const looks = [
  ["System", "system"],
  ["Graphite", "graphite"],
  ["Case File", "casefile"],
  ["Spruce", "spruce"],
  ["Ember", "ember"],
  ["Violet", "violet"],
  ["Crimson", "crimson"],
] as const;
const scenes = [
  ["Calm", "calm"],
  ["Autumn", "autumn"],
  ["Ocean", "ocean"],
  ["Aurora", "aurora"],
  ["Cherry blossom", "sakura"],
] as const;
const removedScenes = ["seasonal", "winter", "monsoon", "cosmos", "seasons", "spring"] as const;
const exact = (name: string) => new RegExp(`^${name}$`, "i");

const themeGroup = () => within(screen.getByRole("radiogroup", { name: "Theme" }));
const pickLook = (name: string) => fireEvent.click(themeGroup().getByRole("radio", { name: exact(name) }));
const group = (name: string) => screen.queryByRole("radiogroup", { name }) ?? screen.queryByRole("group", { name });
const saved = () => JSON.parse(localStorage.getItem("pgt-theme") ?? "null");

afterEach(() => {
  cleanup();
  localStorage.clear();
  ["data-mode", "data-room", "data-accent", "data-scene", "data-motion"].forEach((name) => document.documentElement.removeAttribute(name));
});

describe("AppearanceCard", () => {
  it("offers exactly seven themes", () => {
    render(<AppearanceCard />);
    expect(themeGroup().getAllByRole("radio")).toHaveLength(looks.length);
  });

  it.each(looks)("the Theme group has an accessible %s tile", (name) => {
    render(<AppearanceCard />);
    expect(themeGroup().getByRole("radio", { name: exact(name) })).toBeDefined();
  });

  it("starts on Crimson", () => {
    render(<AppearanceCard />);
    expect((themeGroup().getByRole("radio", { name: exact("Crimson") }) as HTMLInputElement).checked).toBe(true);
    expect(group("Accent")).toBeNull();
  });

  it.each(looks)("%s never shows an Accent control", (name) => {
    render(<AppearanceCard />);
    pickLook(name);
    expect(group("Accent")).toBeNull();
  });

  it("does not offer the old Light/Dark mode control", () => {
    render(<AppearanceCard />);
    expect(screen.queryByRole("radio", { name: exact("Light") })).toBeNull();
    expect(screen.queryByRole("radio", { name: exact("Dark") })).toBeNull();
  });

  it.each(looks)("Scene and Motion stay available with %s", (name) => {
    render(<AppearanceCard />);
    pickLook(name);
    expect(within(group("Scene")!).getAllByRole("radio")).toHaveLength(scenes.length);
    expect(within(group("Motion")!).getAllByRole("radio")).toHaveLength(3);
  });

  it("lists the four scenes in picker order", () => {
    render(<AppearanceCard />);
    const names = within(group("Scene")!)
      .getAllByRole("radio")
      .map((radio) => radio.closest("label")?.textContent?.trim());
    expect(names).toEqual(scenes.map(([name]) => name));
  });

  it.each(scenes)("the %s scene option has a %s preview swatch", (name, scene) => {
    render(<AppearanceCard />);
    const label = within(group("Scene")!).getByRole("radio", { name: exact(name) }).closest("label");
    const swatch = label?.querySelector<HTMLElement>(".scene-swatch");
    expect(swatch?.getAttribute("aria-hidden")).toBe("true");
    expect(swatch?.style.background).toBe(`var(--scene-swatch-${scene})`);
  });

  it.each(scenes.filter(([, scene]) => scene !== "autumn"))("choosing %s persists scene %s", (name, scene) => {
    render(<AppearanceCard />);
    fireEvent.click(within(group("Scene")!).getByRole("radio", { name: exact(name) }));
    expect(saved()).toEqual({ look: "crimson", scene, motion: "full" });
    expect(document.documentElement.getAttribute("data-scene")).toBe(scene);
  });

  it.each(removedScenes)("restores a removed saved %s scene as Autumn", (scene) => {
    localStorage.setItem("pgt-theme", JSON.stringify({ look: "violet", accent: "spruce", scene, motion: "full" }));
    render(<AppearanceCard />);
    expect((within(group("Scene")!).getByRole("radio", { name: exact("Autumn") }) as HTMLInputElement).checked).toBe(true);
  });

  it.each(looks)("choosing %s persists look %s to pgt-theme", (name, look) => {
    render(<AppearanceCard />);
    pickLook(name);
    expect(saved()).toEqual({ look, scene: "autumn", motion: "full" });
  });

  it.each([
    ["Spruce", "dark", "spruce"],
    ["Case File", "light", null],
    ["Graphite", "dark", null],
    ["System", null, null],
  ] as const)("choosing %s applies data-mode=%s and data-room=%s", (name, mode, room) => {
    render(<AppearanceCard />);
    pickLook(name);
    expect(document.documentElement.getAttribute("data-mode")).toBe(mode);
    expect(document.documentElement.getAttribute("data-room")).toBe(room);
  });

  it("keeps scene and motion when the theme changes", () => {
    render(<AppearanceCard />);
    pickLook("Graphite");
    fireEvent.click(within(group("Scene")!).getByRole("radio", { name: exact("Aurora") }));
    fireEvent.click(within(group("Motion")!).getByRole("radio", { name: exact("Reduced") }));
    pickLook("Crimson");
    expect(saved()).toEqual({ look: "crimson", scene: "aurora", motion: "reduced" });
  });

  it("restores a saved theme on first render", () => {
    localStorage.setItem("pgt-theme", JSON.stringify({ look: "casefile", accent: "azure", scene: "ocean", motion: "off" }));
    render(<AppearanceCard />);
    expect((themeGroup().getByRole("radio", { name: exact("Case File") }) as HTMLInputElement).checked).toBe(true);
  });

  it.each([
    ["Graphite", "graphite", "mono"],
    ["Case File", "casefile", "mono"],
    ["System", "system", "mono"],
    ["Ember", "ember", "ember"],
  ] as const)("choosing %s sets data-accent=%s", (name, _look, accent) => {
    render(<AppearanceCard />);
    pickLook(name);
    expect(document.documentElement.getAttribute("data-accent")).toBe(accent);
  });

  it("restores an old saved light mode as Case File", () => {
    localStorage.setItem("pgt-theme", JSON.stringify({ mode: "light", accent: "azure", scene: "calm", motion: "full" }));
    render(<AppearanceCard />);
    expect((themeGroup().getByRole("radio", { name: exact("Case File") }) as HTMLInputElement).checked).toBe(true);
  });
});
