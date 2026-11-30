import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { CountUp } from "./CountUp";

const animate = vi.hoisted(() =>
  vi.fn((_from: number, to: number, options: { onUpdate?: (value: number) => void }) => {
    options.onUpdate?.(to);
    return { stop: () => undefined };
  }),
);

vi.mock("motion/react", async (importOriginal) => ({ ...(await importOriginal<typeof import("motion/react")>()), animate }));

afterEach(() => {
  cleanup();
  animate.mockClear();
});

describe("CountUp", () => {
  it("counts up from 0 on first render", () => {
    render(<CountUp value={10} />);
    expect(animate.mock.calls.at(-1)?.slice(0, 2)).toEqual([0, 10]);
    expect(screen.getByText("10")).toBeDefined();
  });

  it.each([
    [10, 25],
    [25, 10],
    [3, 4],
  ])("when the value changes from %i to %i it animates from the previous value", (before, after) => {
    const { rerender } = render(<CountUp value={before} />);
    rerender(<CountUp value={after} />);
    expect(animate.mock.calls.at(-1)?.slice(0, 2)).toEqual([before, after]);
    expect(screen.getByText(String(after))).toBeDefined();
  });
});
