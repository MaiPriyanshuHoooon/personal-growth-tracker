import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { AppShell } from "./AppShell";
import { json, stubFetch } from "../lib/fetch-stub.fixture";

const tabs = ["Today", "Plan", "Revise", "Insights", "More"];
const modes = ["System", "Light", "Dark"];
const accents = ["Azure", "Spruce", "Ember", "Violet", "Crimson"];
const exact = (name: string) => new RegExp(`^${name}$`, "i");

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  localStorage.clear();
  document.documentElement.removeAttribute("data-mode");
  document.documentElement.removeAttribute("data-accent");
  document.documentElement.removeAttribute("data-theme");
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
  ])("%s group offers %s", (group, name) => {
    render(<AppShell />);
    expect(within(screen.getByRole("group", { name: group })).getByRole("radio", { name: exact(name) })).toBeDefined();
  });

  it.each([
    ["Appearance", modes.length],
    ["Accent", accents.length],
  ] as const)("%s group has exactly %s options", (group, count) => {
    render(<AppShell />);
    expect(within(screen.getByRole("group", { name: group })).getAllByRole("radio")).toHaveLength(count);
  });

  it("starts with System and Spruce checked", () => {
    render(<AppShell />);
    const radio = (group: string, name: string) =>
      within(screen.getByRole("group", { name: group })).getByRole("radio", { name: exact(name) }) as HTMLInputElement;
    expect(radio("Appearance", "System").checked).toBe(true);
    expect(radio("Accent", "Spruce").checked).toBe(true);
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

  it("More opens the Tracks page with its create form", async () => {
    stubFetch({ "GET /api/tracks": () => json([]) });
    render(<AppShell />);
    fireEvent.click(within(screen.getByRole("navigation", { name: "Primary" })).getByRole("button", { name: "More" }));
    const main = within(screen.getByRole("main"));
    expect(await main.findByRole("heading", { name: "Tracks" })).toBeDefined();
    expect(main.getByRole("form", { name: "New track" })).toBeDefined();
  });
});
