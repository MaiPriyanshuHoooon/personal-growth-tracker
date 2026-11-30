import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import { GuitarPage } from "./GuitarPage";
import { installAudio } from "./audio.fixture";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("GuitarPage", () => {
  it("has the large title Guitar", () => {
    installAudio();
    render(<GuitarPage />);
    const title = screen.getByRole("heading", { name: "Guitar" });
    expect(title.className).toContain("t-title1");
  });

  it.each([
    ["Tuner", "Start tuner"],
    ["Metronome", "Start"],
    ["Practice timer", "Start"],
  ])("shows the %s card", (card, button) => {
    installAudio();
    render(<GuitarPage />);
    const region = screen.getByRole("region", { name: card });
    expect(region.className).toContain("card");
    expect(within(region).getByRole("button", { name: button })).toBeDefined();
  });
});
