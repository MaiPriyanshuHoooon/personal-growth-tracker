import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { AppShell } from "./AppShell";
import { insightsChartsJson, insightsSummaryJson, json, problem, stubFetch, sundayReportJson } from "../lib/fetch-stub.fixture";
import { storeTheme, stubReducedMotion } from "../lib/motion-stub.fixture";
import type { Motion } from "../lib/theme";

const tabs = ["Today", "Plan", "Revise", "Insights", "More"];
const modes = ["System", "Graphite", "Case File", "Spruce", "Ember", "Violet", "Crimson"];
const accents = ["Azure", "Spruce", "Ember", "Violet", "Crimson"];
const scenes = ["Calm", "Seasons", "Cosmos", "Aurora", "Ocean"];
const motions = ["Full", "Reduced", "Off"];
const exact = (name: string) => new RegExp(`^${name}$`, "i");
const groupOf = (name: string) => screen.queryByRole("radiogroup", { name }) ?? screen.getByRole("group", { name });
const isoToday = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());

beforeEach(() => storeTheme({ look: "graphite" }));

afterEach(() => {
  cleanup();
  Reflect.deleteProperty(document, "startViewTransition");
  vi.unstubAllGlobals();
  localStorage.clear();
  document.documentElement.removeAttribute("data-mode");
  document.documentElement.removeAttribute("data-room");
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
    ...modes.map((name) => ["Theme", name]),
    ...accents.map((name) => ["Accent", name]),
    ...scenes.map((name) => ["Scene", name]),
    ...motions.map((name) => ["Motion", name]),
  ])("%s group offers %s", (group, name) => {
    render(<AppShell />);
    expect(within(groupOf(group)).getByRole("radio", { name: exact(name) })).toBeDefined();
  });

  it.each([
    ["Theme", modes.length],
    ["Accent", accents.length],
    ["Scene", scenes.length],
    ["Motion", motions.length],
  ] as const)("%s group has exactly %s options", (group, count) => {
    render(<AppShell />);
    expect(within(groupOf(group)).getAllByRole("radio")).toHaveLength(count);
  });

  it("starts with Graphite, Spruce, Calm and Full checked", () => {
    render(<AppShell />);
    const radio = (group: string, name: string) =>
      within(groupOf(group)).getByRole("radio", { name: exact(name) }) as HTMLInputElement;
    expect(radio("Theme", "Graphite").checked).toBe(true);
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
    const radios = within(groupOf(group));
    labels.forEach((label) => fireEvent.click(radios.getByRole("radio", { name: exact(label) })));
    expect(document.documentElement.getAttribute(attribute)).toBe(expected);
    expect((radios.getByRole("radio", { name: exact(labels.at(-1) ?? "") }) as HTMLInputElement).checked).toBe(true);
  });

  it("keeps mode, accent and motion when the scene changes, and saves all four", () => {
    render(<AppShell />);
    const pick = (group: string, name: string) =>
      fireEvent.click(within(groupOf(group)).getByRole("radio", { name: exact(name) }));
    pick("Theme", "Graphite");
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
    expect(JSON.parse(localStorage.getItem("pgt-theme") ?? "null")).toEqual({ look: "graphite", accent: "ember", scene: "cosmos", motion: "reduced" });
  });

  it("restores a saved scene and motion on first render", () => {
    localStorage.setItem("pgt-theme", JSON.stringify({ look: "casefile", accent: "azure", scene: "ocean", motion: "off" }));
    render(<AppShell />);
    const radio = (group: string, name: string) =>
      within(groupOf(group)).getByRole("radio", { name: exact(name) }) as HTMLInputElement;
    expect(radio("Scene", "Ocean").checked).toBe(true);
    expect(radio("Motion", "Off").checked).toBe(true);
  });

  it.each(accents.map((name, i) => [accents[(i + 1) % accents.length] ?? name, name]))(
    "choosing %s then %s sets data-accent to the latter",
    (first, second) => {
      render(<AppShell />);
      const group = within(groupOf("Accent"));
      fireEvent.click(group.getByRole("radio", { name: exact(first) }));
      fireEvent.click(group.getByRole("radio", { name: exact(second) }));
      expect(document.documentElement.getAttribute("data-accent")).toBe(second.toLowerCase());
      expect((group.getByRole("radio", { name: exact(second) }) as HTMLInputElement).checked).toBe(true);
    },
  );

  it.each([
    [["Case File"], "light"],
    [["Graphite"], "dark"],
    [["Graphite", "System"], null],
    [["Case File", "System"], null],
    [["Graphite", "Case File"], "light"],
  ])("choosing %j sets data-mode to %s", (labels, expected) => {
    render(<AppShell />);
    const group = within(groupOf("Theme"));
    labels.forEach((label) => fireEvent.click(group.getByRole("radio", { name: exact(label) })));
    expect(document.documentElement.getAttribute("data-mode")).toBe(expected);
    expect(document.documentElement.hasAttribute("data-theme")).toBe(false);
  });

  it("keeps the chosen accent when the mode changes", () => {
    render(<AppShell />);
    fireEvent.click(within(groupOf("Accent")).getByRole("radio", { name: exact("Violet") }));
    fireEvent.click(within(groupOf("Theme")).getByRole("radio", { name: exact("Case File") }));
    expect(document.documentElement.getAttribute("data-mode")).toBe("light");
    expect(document.documentElement.getAttribute("data-accent")).toBe("violet");
  });

  it.each([
    ["More", "the Tracks page", async (main: ReturnType<typeof within>) => {
      expect(await main.findByRole("heading", { name: "Tracks" })).toBeDefined();
      expect(main.getByRole("form", { name: "New track" })).toBeDefined();
      expect(await main.findByRole("heading", { level: 2, name: "Chat" })).toBeDefined();
      expect(await main.findByRole("button", { name: "New chat" })).toBeDefined();
    }],
    ["Plan", "the roadmap empty state", async (main: ReturnType<typeof within>) => {
      expect(await main.findByRole("button", { name: "Load my 34-week roadmap" })).toBeDefined();
    }],
    ["Insights", "the insights page with the activity heatmap", async (main: ReturnType<typeof within>) => {
      expect(await main.findByRole("heading", { name: "Activity" })).toBeDefined();
      expect(await main.findByRole("region", { name: "Forecast" })).toBeDefined();
      expect(await main.findByRole("region", { name: "Streak" })).toBeDefined();
    }],
    ["Revise", "the revision session", async (main: ReturnType<typeof within>) => {
      expect(await main.findByText("All caught up")).toBeDefined();
      expect(main.getByRole("form", { name: "Add card" })).toBeDefined();
    }],
    ["Revise", "the practice section", async (main: ReturnType<typeof within>) => {
      expect(await main.findByRole("heading", { level: 2, name: "Practice" })).toBeDefined();
      expect(await main.findByRole("form", { name: "Start mock" })).toBeDefined();
    }],
  ])("%s opens %s", async (tab, _label, expectPage) => {
    stubFetch({
      "GET /api/tracks": () => json([]),
      "GET /api/chat": () => json([]),
      "GET /api/plan": () => problem(404, "Not Found"),
      [`GET /api/revision/due?date=${isoToday()}`]: () => json({ date: isoToday(), due: [], cumulative: [], upcoming: [] }),
      "GET /api/gaps": () => json([]),
      "GET /api/interviews": () => json([]),
      [`GET /api/insights/summary?date=${isoToday()}`]: () => json(insightsSummaryJson()),
      [`GET /api/insights/charts?date=${isoToday()}`]: () => json(insightsChartsJson()),
      [`GET /api/insights/report?week=${isoToday()}`]: () => json(sundayReportJson()),
    });
    vi.stubGlobal(
      "ResizeObserver",
      class {
        observe() {}
        unobserve() {}
        disconnect() {}
      },
    );
    render(<AppShell />);
    fireEvent.click(within(screen.getByRole("navigation", { name: "Primary" })).getByRole("button", { name: tab }));
    await expectPage(within(screen.getByRole("main")));
    expect(screen.queryByText("Arriving in a later milestone.")).toBeNull();
  });
});

describe("AppShell: route transitions", () => {
  const heading = () => within(screen.getByRole("main")).getByRole("heading", { level: 1 }).textContent;
  const openRevise = () => fireEvent.click(within(screen.getByRole("navigation", { name: "Primary" })).getByRole("button", { name: "Revise" }));

  const stubViewTransition = () => {
    const callbacks: (() => void)[] = [];
    const startViewTransition = vi.fn((callback: () => void) => {
      callbacks.push(callback);
      const done = Promise.resolve();
      return { finished: done, ready: done, updateCallbackDone: done, skipTransition: () => undefined };
    });
    Object.defineProperty(document, "startViewTransition", { value: startViewTransition, configurable: true, writable: true });
    return { startViewTransition, callbacks };
  };

  it.each([
    ["supported", "full", false, true],
    ["supported", "reduced", false, false],
    ["supported", "off", false, false],
    ["supported", "full", true, false],
    ["unsupported", "full", false, false],
    ["unsupported", "reduced", false, false],
    ["unsupported", "full", true, false],
  ] as [string, Motion, boolean, boolean][])("view transitions %s, %s motion, prefers-reduced %s -> transition %s", (support, motion, prefersReduced, transitions) => {
    stubFetch({});
    stubReducedMotion(prefersReduced);
    storeTheme({ motion });
    const stub = support === "supported" ? stubViewTransition() : null;
    render(<AppShell />);
    openRevise();
    if (!transitions) {
      expect(heading()).toBe("Revise");
      if (stub) expect(stub.startViewTransition).not.toHaveBeenCalled();
      return;
    }
    expect(stub!.startViewTransition).toHaveBeenCalledTimes(1);
    expect(heading()).toBe("Today");
    act(() => stub!.callbacks[0]!());
    expect(heading()).toBe("Revise");
  });
});
