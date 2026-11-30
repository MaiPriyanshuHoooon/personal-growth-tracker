import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { GuitarPage } from "./GuitarPage";
import { installAudio } from "./audio.fixture";
import { callsTo, coachThreadJson, json, practiceSessionJson, problem, stubFetch } from "../lib/fetch-stub.fixture";

vi.mock("@coderline/alphatab", () => ({ AlphaTabApi: class {} }));

const SESSIONS_URL = "/api/guitar/sessions";

const stubGuitar = (routes: Parameters<typeof stubFetch>[0] = {}) =>
  stubFetch({
    "GET /api/guitar/exercises": () => json([]),
    "GET /api/guitar/repertoire": () => json([]),
    "GET /api/coach/guitar_coach": () => json(coachThreadJson()),
    [`POST ${SESSIONS_URL}`]: (body) => json(practiceSessionJson((body as { minutes: number }).minutes), 201),
    ...routes,
  });

beforeEach(() => {
  installAudio();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("GuitarPage", () => {
  it("has the large title Guitar", () => {
    stubGuitar();
    render(<GuitarPage />);
    const title = screen.getByRole("heading", { name: "Guitar" });
    expect(title.className).toContain("t-title1");
  });

  it.each([
    ["Tuner", "Start tuner"],
    ["Metronome", "Start"],
    ["Practice timer", "Start"],
    ["Exercises", "Add exercise"],
    ["Repertoire", "Add song"],
    ["Tab viewer", "Open tab viewer"],
    ["Guitar coach", "Send"],
  ])("shows the %s card", async (card, button) => {
    stubGuitar();
    render(<GuitarPage />);
    const region = screen.getByRole("region", { name: card });
    expect(region.className).toContain("card");
    expect(await within(region).findByRole("button", { name: button })).toBeDefined();
  });
});

describe("GuitarPage: practice timer logging", () => {
  const timer = () => within(screen.getByRole("region", { name: "Practice timer" }));

  const practise = (seconds: number) => {
    vi.useFakeTimers({ toFake: ["Date", "setInterval", "clearInterval"] });
    fireEvent.click(timer().getByRole("button", { name: "Start" }));
    act(() => vi.advanceTimersByTime(seconds * 1000));
    fireEvent.click(timer().getByRole("button", { name: "Stop" }));
  };

  it.each([
    [25 * 60 + 20, 25],
    [91, 2],
  ])("stopping after %i s posts %i minutes and shows Logged N min", async (seconds, minutes) => {
    const fetchMock = stubGuitar();
    render(<GuitarPage />);
    practise(seconds);
    await waitFor(() => expect(callsTo(fetchMock, "POST", SESSIONS_URL)).toHaveLength(1));
    expect(callsTo(fetchMock, "POST", SESSIONS_URL)[0]).toMatchObject({ body: { minutes }, credentials: "include" });
    expect((await timer().findByRole("status")).textContent).toBe(`Logged ${minutes} min`);
  });

  it("stopping under 30 s posts nothing", async () => {
    const fetchMock = stubGuitar();
    render(<GuitarPage />);
    practise(20);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(callsTo(fetchMock, "POST", SESSIONS_URL)).toHaveLength(0);
    expect(timer().queryByText(/Logged/)).toBeNull();
  });

  it("still calls onPracticeComplete with the minutes", async () => {
    stubGuitar();
    const onPracticeComplete = vi.fn();
    render(<GuitarPage onPracticeComplete={onPracticeComplete} />);
    practise(10 * 60);
    expect(onPracticeComplete).toHaveBeenCalledWith(10);
  });

  it("a failed log shows an alert and no Logged message", async () => {
    stubGuitar({ [`POST ${SESSIONS_URL}`]: () => problem(500, "Internal Server Error") });
    render(<GuitarPage />);
    practise(5 * 60);
    expect(await timer().findByRole("alert")).toBeDefined();
    expect(timer().queryByText(/Logged/)).toBeNull();
  });
});
