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

const TOOLS = [
  ["Metronome", "Start"],
  ["Tuner", "Start tuner"],
  ["Timer", "Start"],
  ["Tabs", "Open tab viewer"],
  ["Repertoire", "Add song"],
  ["Exercises", "Add exercise"],
  ["Coach", "Send"],
] as const;

const tiles = () => within(screen.getByRole("list", { name: "Studio tools" }));
const tile = (name: string) => tiles().getByRole("button", { name });
const open = (name: string) => fireEvent.click(tile(name));

describe("GuitarPage: Studio tiles", () => {
  it("lists the seven Studio tools in order as tile buttons", () => {
    stubGuitar();
    render(<GuitarPage />);
    expect(tiles().getAllByRole("listitem")).toHaveLength(7);
    expect(tiles().getAllByRole("button")).toEqual(TOOLS.map(([name]) => tile(name)));
  });

  it.each(TOOLS)("the %s tile has a one-line description", (name) => {
    stubGuitar();
    render(<GuitarPage />);
    expect(tiles().getByRole("button", { name, description: /\S/ })).toBeDefined();
  });

  it("mounts no tool, touches no microphone and loads no coach until a tile is opened", async () => {
    const audio = installAudio();
    const fetchMock = stubGuitar();
    render(<GuitarPage />);
    await new Promise((resolve) => setTimeout(resolve, 20));
    TOOLS.forEach(([name]) => expect(screen.queryByRole("region", { name })).toBeNull());
    expect(audio.getUserMedia).not.toHaveBeenCalled();
    expect(audio.contexts).toHaveLength(0);
    expect(callsTo(fetchMock, "GET", "/api/coach/guitar_coach")).toHaveLength(0);
  });

  it.each(TOOLS)("tapping %s opens only that tool in place with its %s button", async (name, button) => {
    stubGuitar();
    render(<GuitarPage />);
    open(name);
    const region = screen.getByRole("region", { name });
    expect(await within(region).findByRole("button", { name: button })).toBeDefined();
    expect(screen.queryByRole("list", { name: "Studio tools" })).toBeNull();
    TOOLS.filter(([other]) => other !== name).forEach(([other]) => expect(screen.queryByRole("region", { name: other })).toBeNull());
  });

  it.each(TOOLS)("Back to Studio from %s returns to the tiles with focus on that tile", (name) => {
    stubGuitar();
    render(<GuitarPage />);
    open(name);
    fireEvent.click(within(screen.getByRole("region", { name })).getByRole("button", { name: "Back to Studio" }));
    expect(screen.queryByRole("region", { name })).toBeNull();
    expect(document.activeElement).toBe(tile(name));
  });

  it("closing the Tuner releases the microphone", async () => {
    const audio = installAudio();
    stubGuitar();
    render(<GuitarPage />);
    open("Tuner");
    fireEvent.click(screen.getByRole("button", { name: "Start tuner" }));
    await screen.findByRole("button", { name: "Stop tuner" });
    fireEvent.click(screen.getByRole("button", { name: "Back to Studio" }));
    expect(audio.track.stop).toHaveBeenCalled();
    expect(audio.pendingFrames()).toBe(0);
  });
});

describe("GuitarPage: practice timer logging", () => {
  const timer = () => within(screen.getByRole("region", { name: "Timer" }));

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
    open("Timer");
    practise(seconds);
    await waitFor(() => expect(callsTo(fetchMock, "POST", SESSIONS_URL)).toHaveLength(1));
    expect(callsTo(fetchMock, "POST", SESSIONS_URL)[0]).toMatchObject({ body: { minutes }, credentials: "include" });
    expect((await timer().findByRole("status")).textContent).toBe(`Logged ${minutes} min`);
  });

  it("stopping under 30 s posts nothing", async () => {
    const fetchMock = stubGuitar();
    render(<GuitarPage />);
    open("Timer");
    practise(20);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(callsTo(fetchMock, "POST", SESSIONS_URL)).toHaveLength(0);
    expect(timer().queryByText(/Logged/)).toBeNull();
  });

  it("still calls onPracticeComplete with the minutes", async () => {
    stubGuitar();
    const onPracticeComplete = vi.fn();
    render(<GuitarPage onPracticeComplete={onPracticeComplete} />);
    open("Timer");
    practise(10 * 60);
    expect(onPracticeComplete).toHaveBeenCalledWith(10);
  });

  it("a failed log shows an alert and no Logged message", async () => {
    stubGuitar({ [`POST ${SESSIONS_URL}`]: () => problem(500, "Internal Server Error") });
    render(<GuitarPage />);
    open("Timer");
    practise(5 * 60);
    expect(await timer().findByRole("alert")).toBeDefined();
    expect(timer().queryByText(/Logged/)).toBeNull();
  });
});
