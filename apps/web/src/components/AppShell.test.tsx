import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { AppShell } from "./AppShell";

const tabs = ["Today", "Plan", "Revise", "Insights", "More"];
const accents = ["ember", "spruce", "crimson", "violet", "azure"];
const exact = (name: string) => new RegExp(`^${name}$`, "i");

afterEach(() => {
  cleanup();
  document.documentElement.removeAttribute("data-theme");
  document.documentElement.removeAttribute("data-accent");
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

  it.each(accents)("accent group offers %s", (name) => {
    render(<AppShell />);
    const group = within(screen.getByRole("group", { name: "Accent" }));
    expect(group.getByRole("radio", { name: exact(name) })).toBeDefined();
  });

  it.each(accents.map((name, i) => [accents[(i + 1) % accents.length] ?? name, name]))(
    "choosing %s then %s sets data-accent to the latter",
    (first, second) => {
      render(<AppShell />);
      const group = within(screen.getByRole("group", { name: "Accent" }));
      fireEvent.click(group.getByRole("radio", { name: exact(first) }));
      fireEvent.click(group.getByRole("radio", { name: exact(second) }));
      expect(document.documentElement.getAttribute("data-accent")).toBe(second);
      expect((group.getByRole("radio", { name: exact(second) }) as HTMLInputElement).checked).toBe(true);
    },
  );

  it.each([
    [["Light"], "light"],
    [["Dark"], "dark"],
    [["Dark", "System"], null],
    [["Light", "System"], null],
    [["Dark", "Light"], "light"],
  ])("choosing %j sets data-theme to %s", (labels, expected) => {
    render(<AppShell />);
    const group = within(screen.getByRole("group", { name: "Mode" }));
    labels.forEach((label) => fireEvent.click(group.getByRole("radio", { name: exact(label) })));
    expect(document.documentElement.getAttribute("data-theme")).toBe(expected);
  });
});
