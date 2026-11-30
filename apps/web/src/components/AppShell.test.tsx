import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { AppShell } from "./AppShell";
import { json, problem, stubFetch } from "../lib/fetch-stub.fixture";

const tabs = ["Today", "Plan", "Revise", "Insights", "More"];
const modes = ["System", "Light", "Dark"];
const accents = ["Azure", "Spruce", "Ember", "Violet", "Crimson"];
const scenes = ["Calm", "Seasons", "Cosmos", "Aurora", "Ocean"];
const motions = ["Full", "Reduced", "Off"];
const exact = (name: string) => new RegExp(`^${name}$`, "i");

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  localStorage.clear();
  document.documentElement.removeAttribute("data-mode");
  document.documentElement.removeAttribute("data-accent");
  document.documentElement.removeAttribute("data-theme");
  document.documentElement.removeAttribute("data-scene");
  document.documentElement.removeAttribute("data-motion");
});

describe("AppShell", () => {
  it.each(tabs)("primary nav contains %s", (name) => {
    render(<AppShell />);
    const nav = within(screen.getByRole("navigation", { name: "Primary" }));
    const item = nav.queryByRole("link", { name }) ?? nav.queryByRole("button", { name });
    expect(item).not.toBeNull();
  });

  it("shows the current page title as the main h1, Today by default", () => {
    render(<AppShell />);
    const main = within(screen.getByRole("main"));
    expect(main.getByRole("heading", { level: 1 }).textContent).toBe("Today");
  });

  it.each([
    ...modes.map((name) => ["Appearance", name]),
    ...accents.map((name) => ["Accent", name]),
    ...scenes.map((name) => ["Scene", name]),
    ...motions.map((name) => ["Motion", name]),
  ])("%s group offers %s", (group, name) => {
    render(<AppShell />);
    expect(within(screen.getByRole("group", { name: group })).getByRole("radio", { name: exact(name) })).toBeDefined();
  });

  it.each([
    ["Appearance", modes.length],
    ["Accent", accents.length],
    ["Scene", scenes.length],
    ["Motion", motions.length],
  ] as const)("%s group has exactly %s options", (group, count) => {
    render(<AppShell />);
    expect(within(screen.getByRole("group", { name: group })).getAllByRole("radio")).toHaveLength(count);
  });

  it("starts with System, Spruce, Calm and Full checked", () => {
    render(<AppShell />);
    const radio = (group: string, name: string) =>
      within(screen.getByRole("group", { name: group })).getByRole("radio", { name: exact(name) }) as HTMLInputElement;
    expect(radio("Appearance", "System").checked).toBe(true);
    expect(radio("Accent", "Spruce").checked).toBe(true);
    expect(radio("Scene", "Calm").checked).toBe(true);
    expect(radio("Motion", "Full").checked).toBe(true);
  });

  it.each([
    ["Scene", ["Cosmos"], "data-scene", "cosmos"],
    ["Scene", ["Seasons"], "data-scene", "seasons"],
    ["Scene", ["Aurora"], "data-scene", "aurora"],
    ["Scene", ["Ocean"], "data-scene", "ocean"],
    ["Scene", ["Ocean", "Calm"], "data-scene", "calm"],
    ["Motion", ["Reduced"], "data-motion", "reduced"],
    ["Motion", ["Off"], "data-motion", "off"],
    ["Motion", ["Off", "Full"], "data-motion", "full"],
  ] as const)("%s choosing %j sets %s to %s", (group, labels, attribute, expected) => {
    render(<AppShell />);
    const radios = within(screen.getByRole("group", { name: group }));
    labels.forEach((label) => fireEvent.click(radios.getByRole("radio", { name: exact(label) })));
    expect(document.documentElement.getAttribute(attribute)).toBe(expected);
    expect((radios.getByRole("radio", { name: exact(labels.at(-1) ?? "") }) as HTMLInputElement).checked).toBe(true);
  });

  it("keeps mode, accent and motion when the scene changes, and saves all four", () => {
    render(<AppShell />);
    const pick = (group: string, name: string) =>
      fireEvent.click(within(screen.getByRole("group", { name: group })).getByRole("radio", { name: exact(name) }));
    pick("Appearance", "Dark");
    pick("Accent", "Ember");
    pick("Motion", "Reduced");
    pick("Scene", "Cosmos");
    const root = document.documentElement;
    expect([root.getAttribute("data-mode"), root.getAttribute("data-accent"), root.getAttribute("data-motion"), root.getAttribute("data-scene")]).toEqual([
      "dark",
      "ember",
      "reduced",
      "cosmos",
    ]);
    expect(JSON.parse(localStorage.getItem("pgt-theme") ?? "null")).toEqual({ mode: "dark", accent: "ember", scene: "cosmos", motion: "reduced" });
  });

  it("restores a saved scene and motion on first render", () => {
    localStorage.setItem("pgt-theme", JSON.stringify({ mode: "light", accent: "azure", scene: "ocean", motion: "off" }));
    render(<AppShell />);
    const radio = (group: string, name: string) =>
      within(screen.getByRole("group", { name: group })).getByRole("radio", { name: exact(name) }) as HTMLInputElement;
    expect(radio("Scene", "Ocean").checked).toBe(true);
    expect(radio("Motion", "Off").checked).toBe(true);
  });

  it.each(accents.map((name, i) => [accents[(i + 1) % accents.length] ?? name, name]))(
    "choosing %s then %s sets data-accent to the latter",
    (first, second) => {
      render(<AppShell />);
      const group = within(screen.getByRole("group", { name: "Accent" }));
      fireEvent.click(group.getByRole("radio", { name: exact(first) }));
      fireEvent.click(group.getByRole("radio", { name: exact(second) }));
      expect(document.documentElement.getAttribute("data-accent")).toBe(second.toLowerCase());
      expect((group.getByRole("radio", { name: exact(second) }) as HTMLInputElement).checked).toBe(true);
    },
  );

  it.each([
    [["Light"], "light"],
    [["Dark"], "dark"],
    [["Dark", "System"], null],
    [["Light", "System"], null],
    [["Dark", "Light"], "light"],
  ])("choosing %j sets data-mode to %s", (labels, expected) => {
    render(<AppShell />);
    const group = within(screen.getByRole("group", { name: "Appearance" }));
    labels.forEach((label) => fireEvent.click(group.getByRole("radio", { name: exact(label) })));
    expect(document.documentElement.getAttribute("data-mode")).toBe(expected);
    expect(document.documentElement.hasAttribute("data-theme")).toBe(false);
  });

  it("keeps the chosen accent when the mode changes", () => {
    render(<AppShell />);
    fireEvent.click(within(screen.getByRole("group", { name: "Accent" })).getByRole("radio", { name: exact("Violet") }));
    fireEvent.click(within(screen.getByRole("group", { name: "Appearance" })).getByRole("radio", { name: exact("Dark") }));
    expect(document.documentElement.getAttribute("data-mode")).toBe("dark");
    expect(document.documentElement.getAttribute("data-accent")).toBe("violet");
  });

  it.each([
    ["More", "the Tracks page", async (main: ReturnType<typeof within>) => {
      expect(await main.findByRole("heading", { name: "Tracks" })).toBeDefined();
      expect(main.getByRole("form", { name: "New track" })).toBeDefined();
    }],
    ["Plan", "the roadmap empty state", async (main: ReturnType<typeof within>) => {
      expect(await main.findByRole("button", { name: "Load my 34-week roadmap" })).toBeDefined();
    }],
    ["Insights", "the activity heatmap", async (main: ReturnType<typeof within>) => {
      expect(await main.findByRole("heading", { name: "Activity" })).toBeDefined();
    }],
  ])("%s opens %s", async (tab, _label, expectPage) => {
    stubFetch({ "GET /api/tracks": () => json([]), "GET /api/plan": () => problem(404, "Not Found") });
    render(<AppShell />);
    fireEvent.click(within(screen.getByRole("navigation", { name: "Primary" })).getByRole("button", { name: tab }));
    await expectPage(within(screen.getByRole("main")));
    expect(screen.queryByText("Arriving in a later milestone.")).toBeNull();
  });
});
