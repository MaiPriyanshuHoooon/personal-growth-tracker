import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { Metronome } from "./Metronome";
import { installAudio } from "./audio.fixture";
import { resetPractice } from "./practiceStore";

const slider = () => screen.getByRole("slider", { name: "Tempo" }) as HTMLInputElement;
const bpmInput = () => screen.getByRole("spinbutton", { name: "BPM" }) as HTMLInputElement;
const beatsSelect = () => screen.getByRole("combobox", { name: "Beats per bar" }) as HTMLSelectElement;
const dots = () => within(screen.getByRole("list", { name: "Beats" })).getAllByRole("listitem");
const tick = (ms: number) => act(() => vi.advanceTimersByTime(ms));

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  cleanup();
  resetPractice();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("Metronome", () => {
  it("starts at 120 BPM in 4/4 with tempo limits 30–300", () => {
    installAudio();
    render(<Metronome />);
    expect(slider().value).toBe("120");
    expect(bpmInput().value).toBe("120");
    expect([slider().min, slider().max]).toEqual(["30", "300"]);
    expect(beatsSelect().value).toBe("4");
    expect([...beatsSelect().options].map((o) => o.value)).toEqual(["2", "3", "4", "5", "6", "7"]);
    expect(dots()).toHaveLength(4);
  });

  it("moves the number input with the slider", () => {
    installAudio();
    render(<Metronome />);
    fireEvent.change(slider(), { target: { value: "90" } });
    expect(bpmInput().value).toBe("90");
  });

  it.each([
    ["75", "75"],
    ["500", "300"],
    ["10", "30"],
    ["", "120"],
  ])("typing %s into BPM settles on %s", (typed, settled) => {
    installAudio();
    render(<Metronome />);
    fireEvent.change(bpmInput(), { target: { value: typed } });
    fireEvent.blur(bpmInput());
    expect(bpmInput().value).toBe(settled);
    expect(slider().value).toBe(settled);
  });

  it.each([2, 3, 5, 7])("shows %i beat dots for %i beats per bar", (beats) => {
    installAudio();
    render(<Metronome />);
    fireEvent.change(beatsSelect(), { target: { value: String(beats) } });
    expect(dots()).toHaveLength(beats);
  });

  it("schedules accented clicks ahead of time with a gain envelope", () => {
    const audio = installAudio();
    render(<Metronome />);
    fireEvent.click(screen.getByRole("button", { name: "Start metronome" }));
    expect(audio.contexts).toHaveLength(1);
    audio.contexts[0]!.currentTime = 2;
    tick(25);
    const starts = audio.clicks.map((c) => c.start);
    expect(starts).toEqual([0.05, 2.05].map((t) => expect.closeTo(t, 6)));
    expect(audio.clicks.map((c) => c.frequency)).toEqual([1500, 1500]);
    expect(audio.clicks.every((c) => c.stop > c.start)).toBe(true);
    expect(audio.envelope.setValueAtTime).toHaveBeenCalled();
    expect(audio.envelope.exponentialRampToValueAtTime).toHaveBeenCalled();
  });

  it("skips missed beats after a long timer gap instead of bursting them in the past", () => {
    const audio = installAudio();
    render(<Metronome />);
    fireEvent.click(screen.getByRole("button", { name: "Start metronome" }));
    const scheduledBefore = audio.clicks.length;
    audio.contexts[0]!.currentTime = 300.46;
    tick(25);
    const late = audio.clicks.slice(scheduledBefore);
    expect(late.length).toBeGreaterThan(0);
    expect(late.every((c) => c.start >= 300.46)).toBe(true);
  });

  it("lights the beat dot when its click sounds", () => {
    installAudio();
    render(<Metronome />);
    fireEvent.click(screen.getByRole("button", { name: "Start metronome" }));
    tick(60);
    expect(dots()[0]!.getAttribute("aria-current")).toBe("true");
    expect(dots()[1]!.getAttribute("aria-current")).toBeNull();
  });

  it("stops scheduling and closes audio on stop", () => {
    const audio = installAudio();
    render(<Metronome />);
    fireEvent.click(screen.getByRole("button", { name: "Start metronome" }));
    fireEvent.click(screen.getByRole("button", { name: "Stop metronome" }));
    expect(audio.contexts[0]!.close).toHaveBeenCalled();
    const scheduled = audio.clicks.length;
    audio.contexts[0]!.currentTime = 5;
    tick(200);
    expect(audio.clicks).toHaveLength(scheduled);
    expect(screen.getByRole("button", { name: "Start metronome" })).toBeDefined();
  });

  it("keeps clicking after unmount and shows running again on remount", () => {
    const audio = installAudio();
    render(<Metronome />);
    fireEvent.click(screen.getByRole("button", { name: "Start metronome" }));
    cleanup();
    expect(audio.contexts[0]!.close).not.toHaveBeenCalled();
    audio.contexts[0]!.currentTime = 5;
    tick(25);
    expect(audio.clicks.at(-1)!.start).toBeGreaterThan(4);
    render(<Metronome />);
    expect(screen.getByRole("button", { name: "Stop metronome" })).toBeDefined();
  });

  it.each([
    ["four even taps", [0, 500, 1000, 1500], "120"],
    ["the last four of five taps", [0, 3000, 4000, 5000, 6000], "60"],
    ["a single tap keeps the tempo", [0], "120"],
    ["a long pause starts over", [0, 500, 5000], "120"],
    ["a long pause then two taps", [0, 500, 5000, 5250], "240"],
  ])("tap tempo with %s → %s BPM", (_label, taps, bpm) => {
    installAudio();
    render(<Metronome />);
    const now = vi.spyOn(performance, "now");
    for (const time of taps) {
      now.mockReturnValue(time);
      fireEvent.click(screen.getByRole("button", { name: "Tap tempo" }));
    }
    expect(bpmInput().value).toBe(bpm);
  });
});
