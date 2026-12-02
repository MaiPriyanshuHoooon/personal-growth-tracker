import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { PracticeTimer } from "./PracticeTimer";
import { resetPractice } from "./practiceStore";

const clock = () => screen.getByRole("timer").textContent;
const press = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
const wait = (seconds: number) => act(() => vi.advanceTimersByTime(seconds * 1000));

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  cleanup();
  resetPractice();
  vi.useRealTimers();
});

describe("PracticeTimer", () => {
  it.each([
    [0, "00:00"],
    [5, "00:05"],
    [65, "01:05"],
    [600, "10:00"],
    [3725, "62:05"],
  ])("after %i s shows %s", (seconds, text) => {
    render(<PracticeTimer onComplete={vi.fn()} />);
    press("Start");
    wait(seconds);
    expect(clock()).toBe(text);
  });

  it("keeps counting after unmount and remount", () => {
    render(<PracticeTimer onComplete={vi.fn()} />);
    press("Start");
    wait(10);
    cleanup();
    wait(20);
    render(<PracticeTimer onComplete={vi.fn()} />);
    expect(clock()).toBe("00:30");
    expect(screen.getByRole("button", { name: "Pause" })).toBeDefined();
  });

  it("pauses and resumes without losing time", () => {
    render(<PracticeTimer onComplete={vi.fn()} />);
    press("Start");
    wait(10);
    press("Pause");
    wait(30);
    expect(clock()).toBe("00:10");
    press("Resume");
    wait(5);
    expect(clock()).toBe("00:15");
  });

  it("reset clears the time without logging", () => {
    const onComplete = vi.fn();
    render(<PracticeTimer onComplete={onComplete} />);
    press("Start");
    wait(90);
    press("Reset");
    expect(clock()).toBe("00:00");
    expect(onComplete).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Start" })).toBeDefined();
  });

  it.each([
    [25 * 60 + 20, 25],
    [89, 1],
    [91, 2],
    [20, null],
  ])("stopping after %i s logs %s minutes", (seconds, minutes) => {
    const onComplete = vi.fn();
    render(<PracticeTimer onComplete={onComplete} />);
    press("Start");
    wait(seconds);
    press("Stop");
    expect(onComplete.mock.calls).toEqual(minutes === null ? [] : [[minutes]]);
    expect(clock()).toBe("00:00");
  });

  it("disables Stop and Reset before starting", () => {
    render(<PracticeTimer onComplete={vi.fn()} />);
    expect((screen.getByRole("button", { name: "Stop" }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole("button", { name: "Reset" }) as HTMLButtonElement).disabled).toBe(true);
  });
});
