import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { StreakFlame } from "./StreakFlame";

const flame = (days: number) => screen.getByRole("img", { name: `${days}-day streak` });
const scaleOf = (days: number) => {
  render(<StreakFlame days={days} animated />);
  const value = Number.parseFloat(flame(days).style.getPropertyValue("--flame-scale"));
  cleanup();
  return value;
};

afterEach(cleanup);

describe("StreakFlame", () => {
  it.each([1, 2, 7, 30])("labels a %i-day streak as an image with visible text", (days) => {
    render(<StreakFlame days={days} animated />);
    expect(flame(days).textContent).toContain(`${days}-day streak`);
  });

  it("renders nothing for a zero streak", () => {
    const { container } = render(<StreakFlame days={0} animated />);
    expect(container.childElementCount).toBe(0);
  });

  it.each([
    [1, 2],
    [2, 7],
    [7, 14],
  ])("the flame for %i days is smaller than for %i days", (shorter, longer) => {
    expect(scaleOf(shorter)).toBeLessThan(scaleOf(longer));
  });

  it.each([1, 7, 30, 365])("flame scale for %i days stays between 1 and 2", (days) => {
    const scale = scaleOf(days);
    expect(scale).toBeGreaterThanOrEqual(1);
    expect(scale).toBeLessThanOrEqual(2);
  });

  it.each([
    [true, "true"],
    [false, "false"],
  ])("animated=%s marks data-animated=%s", (animated, expected) => {
    render(<StreakFlame days={3} animated={animated} />);
    expect(flame(3).getAttribute("data-animated")).toBe(expected);
  });
});
