import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import { Constellation } from "./Constellation";
import { resetDelight, storeTheme, stubReducedMotion } from "../lib/motion-stub.fixture";
import type { Motion } from "../lib/theme";

const stars = [
  { topic: "Graphs", mastered: true, brightness: 1 },
  { topic: "Heaps", mastered: false, brightness: 0.5 },
  { topic: "Tries", mastered: false, brightness: 0 },
];

const sky = () => screen.getByRole("img", { name: "Topic constellation" });

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  resetDelight();
});

describe("Constellation", () => {
  it("draws an SVG with one star per topic", () => {
    render(<Constellation stars={stars} />);
    expect(sky().tagName.toLowerCase()).toBe("svg");
    expect([...sky().querySelectorAll("[data-topic]")].map((star) => star.getAttribute("data-topic"))).toEqual(["Graphs", "Heaps", "Tries"]);
    expect(sky().querySelectorAll(".star")).toHaveLength(0);
  });

  it.each([
    ["Graphs", "true", "Graphs (mastered)"],
    ["Heaps", "false", "Heaps"],
    ["Tries", "false", "Tries"],
  ])("%s is marked mastered=%s with title %s", (topic, mastered, title) => {
    render(<Constellation stars={stars} />);
    expect(sky().querySelector(`[data-topic="${topic}"]`)?.getAttribute("data-mastered")).toBe(mastered);
    expect(within(sky()).getByTitle(title)).toBeDefined();
  });

  it("a mastered star is brighter than the rest", () => {
    render(<Constellation stars={stars} />);
    const opacity = (topic: string) => Number(sky().querySelector(`[data-topic="${topic}"]`)?.getAttribute("opacity") ?? Number.NaN);
    expect(opacity("Graphs")).toBeGreaterThan(opacity("Heaps"));
    expect(opacity("Heaps")).toBeGreaterThan(opacity("Tries"));
  });

  it.each<[string, boolean, Motion, boolean]>([
    ["full motion", false, "full", true],
    ["prefers reduced motion", true, "full", false],
    ["Reduced setting", false, "reduced", false],
    ["Off setting", false, "off", false],
  ])("%s -> twinkle %s", (_label, prefersReduced, motion, twinkles) => {
    stubReducedMotion(prefersReduced);
    storeTheme({ motion });
    render(<Constellation stars={stars} />);
    expect(sky().querySelectorAll(".twinkle").length > 0).toBe(twinkles);
  });

  it("with no topics says so", () => {
    render(<Constellation stars={[]} />);
    expect(screen.getByText("No topics yet")).toBeDefined();
  });
});
