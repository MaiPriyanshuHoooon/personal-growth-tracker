import { Profiler } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { Tuner } from "./Tuner";
import { installAudio, removeMediaDevices } from "./audio.fixture";

const start = async () => {
  fireEvent.click(screen.getByRole("button", { name: "Start tuner" }));
  await screen.findByRole("button", { name: "Stop tuner" });
};

const expectNeedle = (cents: number) => {
  const meter = screen.getByRole("meter", { name: /tuning offset/i });
  expect(Number(meter.getAttribute("aria-valuenow"))).toBe(cents);
  expect(meter.querySelector(".tuner-needle")?.getAttribute("style")).toContain(`rotate(${(cents * 9) / 10}deg)`);
};

const listen = (audio: ReturnType<typeof installAudio>, hz: number | null) => {
  audio.setSignal(hz);
  act(() => audio.runFrame());
};

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("Tuner", () => {
  it("asks for the microphone only (no camera) when started", async () => {
    const audio = installAudio();
    render(<Tuner />);
    expect(audio.getUserMedia).not.toHaveBeenCalled();
    await start();
    expect(audio.getUserMedia).toHaveBeenCalledTimes(1);
    const constraints = (audio.getUserMedia.mock.calls[0] as unknown[])[0] as MediaStreamConstraints;
    expect(constraints.audio).toBeTruthy();
    expect(constraints.video).toBeUndefined();
  });

  it.each([
    ["in tune", 110, "A2", "In tune", 0],
    ["a little sharp", 110.2, "A2", "In tune", 3],
    ["sharp", 111.92, "A2", "30 cents sharp", 30],
    ["flat", 108.11, "A2", "30 cents flat", -30],
    ["high E in tune", 329.63, "E4", "In tune", 0],
  ])("shows %s: %f Hz → %s, %s, needle at %i cents", async (_label, hz, note, status, cents) => {
    const audio = installAudio();
    render(<Tuner />);
    await start();
    listen(audio, hz);
    expect(screen.getByText(note)).toBeDefined();
    expect(screen.getByRole("status").textContent).toBe(status);
    expectNeedle(cents);
  });

  it("asks to play a string when it hears silence", async () => {
    const audio = installAudio();
    render(<Tuner />);
    await start();
    listen(audio, null);
    expect(screen.getByRole("status").textContent).toBe("Play a string");
  });

  it("keeps the loop running on every animation frame", async () => {
    const audio = installAudio();
    render(<Tuner />);
    await start();
    listen(audio, 110);
    expect(audio.pendingFrames()).toBe(1);
  });

  it.each([
    ["the same note and cents", 1, 110, 110],
    ["silence", 1, null, null],
    ["a new reading", 2, 110, 111.92],
  ])("after a first frame, five frames of %s commit at most %i renders", async (_label, maxRenders, firstHz, secondHz) => {
    const audio = installAudio();
    const commits = vi.fn();
    render(
      <Profiler id="tuner" onRender={commits}>
        <Tuner />
      </Profiler>,
    );
    await start();
    listen(audio, firstHz);
    const before = commits.mock.calls.length;
    for (let frame = 0; frame < 5; frame += 1) listen(audio, secondHz);
    expect(commits.mock.calls.length - before).toBeLessThanOrEqual(maxRenders);
  });

  it.each([
    ["string 6 · E2", 110, "E2", "500 cents sharp", 50],
    ["string 5 · A2", 110, "A2", "In tune", 0],
    ["string 1 · E4", 329.63, "E4", "In tune", 0],
    ["Auto", 110, "A2", "In tune", 0],
  ])("measures against the selected %s", async (option, hz, note, status, needle) => {
    const audio = installAudio();
    render(<Tuner />);
    const strings = screen.getByRole("radiogroup", { name: "String" });
    expect(strings.querySelectorAll("input[type=radio]")).toHaveLength(7);
    fireEvent.click(screen.getByRole("radio", { name: option }));
    await start();
    listen(audio, hz);
    expect(screen.getByText(note)).toBeDefined();
    expect(screen.getByRole("status").textContent).toBe(status);
    expectNeedle(needle);
  });

  it.each([
    ["denied", () => installAudio({ deny: true }), /allow/i],
    ["unsupported", () => { installAudio(); removeMediaDevices(); }, /doesn't support/i],
  ])("explains how to fix a %s microphone in an alert", async (_label, setup, message) => {
    setup();
    render(<Tuner />);
    fireEvent.click(screen.getByRole("button", { name: "Start tuner" }));
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toMatch(message);
    expect(screen.getByRole("button", { name: "Start tuner" })).toBeDefined();
  });

  it.each([
    ["stopped", () => fireEvent.click(screen.getByRole("button", { name: "Stop tuner" }))],
    ["unmounted", () => cleanup()],
  ])("releases the microphone when %s", async (_label, end) => {
    const audio = installAudio();
    render(<Tuner />);
    await start();
    act(() => end());
    expect(audio.track.stop).toHaveBeenCalled();
    expect(audio.contexts[0]!.close).toHaveBeenCalled();
    expect(audio.pendingFrames()).toBe(0);
  });
});
