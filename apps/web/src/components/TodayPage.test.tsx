import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { TodayPage } from "./TodayPage";
import { addDays, callsTo, insightsSummaryJson, json, never, problem, requestOf, streakJson, stubFetch, taskJson, todayJson, trackJson, type TaskJson } from "../lib/fetch-stub.fixture";
import { animatesOnlyTransformAndOpacity, resetDelight, storeTheme, stubReducedMotion } from "../lib/motion-stub.fixture";
import type { Motion, Scene } from "../lib/theme";

const RECALL = taskJson({ id: "44444444-4444-4444-8444-444444444444", title: "Active recall", minutes: 10, startLocal: "07:00" });
const LESSON = taskJson({ id: "55555555-5555-4555-8555-555555555555", title: "Course lesson", minutes: 75, startLocal: "08:00", position: 1 });
const NOTES = taskJson({ id: "66666666-6666-4666-8666-666666666666", title: "Write notes", minutes: 15, position: 2 });
const DONE_NOTES: TaskJson = { ...NOTES, status: "done", completedAt: "2026-11-30T03:00:00.000Z" };

const TODAY = "2026-11-30";
const SUMMARY_URL = `/api/insights/summary?date=${TODAY}`;
const DUE_URL = `/api/revision/due?date=${TODAY}`;

let cardCount = 0;
const cardJson = (topic: string, dueOn: string) => {
  cardCount += 1;
  return {
    id: `bcbcbcbc-bcbc-4bcb-8bcb-${String(cardCount).padStart(12, "0")}`,
    topic,
    front: `${topic} front`,
    back: `${topic} back`,
    step: 1,
    dueOn,
    pool: "active",
    source: "manual",
    resolveFromBlank: false,
    createdAt: "2026-11-20T04:00:00.000Z",
  };
};
const dueJson = (due: unknown[]) => ({ date: TODAY, due, cumulative: [], upcoming: [] });
const streakOf = (current: number) => insightsSummaryJson({ streak: streakJson({ current }) });

const completeUrl = (id: string) => `/api/tasks/${id}/complete`;
const uncompleteUrl = (id: string) => `/api/tasks/${id}/uncomplete`;

const box = (name: string) => screen.getByRole("checkbox", { name });
const checked = (name: string) => box(name).getAttribute("aria-checked");
const progress = () => screen.getByRole("img", { name: /study/i }).getAttribute("aria-label") ?? "";
const toast = () => screen.queryByText("Marked done");

const renderDay = async (tasks: TaskJson[], routes: Parameters<typeof stubFetch>[0] = {}) => {
  const fetchMock = stubFetch({
    "GET /api/today": () => json(todayJson(tasks)),
    "GET /api/tracks": () => json([trackJson()]),
    [`GET ${SUMMARY_URL}`]: () => json(streakOf(0)),
    [`GET ${DUE_URL}`]: () => json(dueJson([])),
    ...routes,
  });
  render(<TodayPage today={TODAY} />);
  if (tasks.length) await screen.findByRole("checkbox", { name: tasks[0]!.title });
  else await screen.findByText("Nothing planned today");
  return fetchMock;
};

afterEach(() => {
  vi.useRealTimers();
  cleanup();
  vi.unstubAllGlobals();
  resetDelight();
});

const burst = () => document.querySelector<HTMLElement>('[data-testid="tick-burst"]');
const confetti = () => document.querySelector<HTMLElement>('[data-testid="confetti"]');
const anyStreak = () => screen.queryByRole("img", { name: /-day streak$/ });
const flushPromises = () =>
  act(async () => {
    for (let i = 0; i < 10; i += 1) await Promise.resolve();
  });
const doneJson = (task: TaskJson): TaskJson => ({ ...task, status: "done", completedAt: "2026-11-30T03:00:00.000Z" });
const activityCalls = (fetchMock: ReturnType<typeof stubFetch>) => fetchMock.mock.calls.map(requestOf).filter((call) => call.url.startsWith("/api/activity"));

describe("TodayPage: loading", () => {
  it("lists today's tasks in server order as checkboxes named by title with minutes", async () => {
    const fetchMock = await renderDay([RECALL, LESSON, NOTES]);
    expect(callsTo(fetchMock, "GET", "/api/today")).toHaveLength(1);
    expect(screen.queryByRole("radio", { name: /graphite/i })).toBeNull();
    const boxes = screen.getAllByRole("checkbox");
    expect(boxes.map((b) => b.getAttribute("aria-checked"))).toEqual(["false", "false", "false"]);
    [
      [RECALL.title, "10 min"],
      [LESSON.title, "75 min"],
      [NOTES.title, "15 min"],
    ].forEach(([title, minutes], i) => {
      expect(boxes[i]).toBe(box(title!));
      expect(within(boxes[i]!.closest("li") as HTMLElement).getByText(minutes!)).toBeDefined();
    });
  });

  it.each([
    ["nothing done", [RECALL, LESSON, NOTES], "Study 0 of 100 min", "Tasks 0 of 3 done", 0],
    ["one done", [RECALL, LESSON, DONE_NOTES], "Study 15 of 100 min", "Tasks 1 of 3 done", 2],
    ["single task", [LESSON], "Study 0 of 75 min", "Tasks 0 of 1 done", 0],
  ])("rings show totals from the response and draw no arc at zero: %s", async (_label, tasks, study, count, arcs) => {
    await renderDay(tasks);
    expect(progress()).toContain(study);
    expect(progress()).toContain(count);
    const rings = screen.getByRole("img", { name: /study/i });
    expect(rings.querySelectorAll("circle.ring-track")).toHaveLength(2);
    expect(rings.querySelectorAll("circle:not(.ring-track)")).toHaveLength(arcs);
  });

  it("shows a done task as checked", async () => {
    await renderDay([RECALL, DONE_NOTES]);
    expect(checked(NOTES.title)).toBe("true");
    expect(checked(RECALL.title)).toBe("false");
  });

  it.each([
    ["empty day", () => json(todayJson([])), "status"],
    ["load failure", () => problem(500, "Internal Server Error"), "alert"],
  ])("%s shows no checkboxes", async (_label, reply, role) => {
    stubFetch({ "GET /api/today": reply, "GET /api/tracks": () => json([trackJson()]) });
    render(<TodayPage today={TODAY} />);
    if (role === "alert") expect(await screen.findByRole("alert")).toBeDefined();
    else expect(await screen.findByText("Nothing planned today")).toBeDefined();
    expect(screen.queryAllByRole("checkbox")).toHaveLength(0);
  });
});

describe("TodayPage: quick add on an empty day", () => {
  const form = () => within(screen.getByRole("form", { name: "Quick add" }));

  it("offers the caller's tracks in the Track select", async () => {
    stubFetch({
      "GET /api/today": () => json(todayJson([])),
      "GET /api/tracks": () =>
        json([trackJson(), trackJson({ id: "33333333-3333-4333-8333-333333333333", name: "Guitar", template: "habit", color: "ember" })]),
    });
    render(<TodayPage today={TODAY} />);
    await screen.findByText("Nothing planned today");
    const select = form().getByRole("combobox", { name: "Track" });
    await waitFor(() => expect(within(select).getAllByRole("option")).toHaveLength(2));
    const guitar = within(select).getByRole("option", { name: "Guitar" }) as HTMLOptionElement;
    expect(guitar.value).toBe("33333333-3333-4333-8333-333333333333");
  });

  it("creates a task for the response date and shows it", async () => {
    const created = taskJson({ title: "Read chapter", minutes: 45 });
    let tasks: TaskJson[] = [];
    const fetchMock = stubFetch({
      "GET /api/today": () => json(todayJson(tasks)),
      "GET /api/tracks": () => json([trackJson()]),
      "POST /api/tasks": () => {
        tasks = [created];
        return json(created, 201);
      },
    });
    render(<TodayPage today={TODAY} />);
    await screen.findByText("Nothing planned today");
    await waitFor(() => expect(within(form().getByRole("combobox", { name: "Track" })).getAllByRole("option")).toHaveLength(1));
    fireEvent.change(form().getByLabelText("Title"), { target: { value: "Read chapter" } });
    fireEvent.change(form().getByLabelText("Minutes"), { target: { value: "45" } });
    fireEvent.click(form().getByRole("button", { name: "Add" }));
    expect(await screen.findByRole("checkbox", { name: "Read chapter" })).toBeDefined();
    expect(callsTo(fetchMock, "POST", "/api/tasks")[0]?.body).toEqual({
      trackId: "11111111-1111-4111-8111-111111111111",
      plannedDate: "2026-11-30",
      title: "Read chapter",
      minutes: 45,
    });
    expect(screen.queryByText("Nothing planned today")).toBeNull();
    expect(progress()).toContain("Study 0 of 45 min");
    expect(progress()).toContain("Tasks 0 of 1 done");
  });

  it.each([
    ["empty title", "", "30"],
    ["whitespace title", "   ", "30"],
    ["title over 120 characters", "x".repeat(121), "30"],
    ["zero minutes", "Read", "0"],
    ["over 600 minutes", "Read", "601"],
  ])("rejects %s without calling the api", async (_label, title, minutes) => {
    const fetchMock = await renderDay([]);
    await waitFor(() => expect(within(form().getByRole("combobox", { name: "Track" })).getAllByRole("option")).toHaveLength(1));
    fireEvent.change(form().getByLabelText("Title"), { target: { value: title } });
    fireEvent.change(form().getByLabelText("Minutes"), { target: { value: minutes } });
    fireEvent.click(form().getByRole("button", { name: "Add" }));
    await act(async () => undefined);
    expect(callsTo(fetchMock, "POST", "/api/tasks")).toHaveLength(0);
  });

  it("shows a create failure in an alert", async () => {
    await renderDay([], { "POST /api/tasks": () => problem(400, "Bad Request") });
    await waitFor(() => expect(within(form().getByRole("combobox", { name: "Track" })).getAllByRole("option")).toHaveLength(1));
    fireEvent.change(form().getByLabelText("Title"), { target: { value: "Read" } });
    fireEvent.change(form().getByLabelText("Minutes"), { target: { value: "30" } });
    fireEvent.click(form().getByRole("button", { name: "Add" }));
    expect(await screen.findByRole("alert")).toBeDefined();
    expect(screen.queryAllByRole("checkbox")).toHaveLength(0);
  });
});

describe("TodayPage: optimistic tick", () => {
  it("ticking flips the box and totals before the server answers, then calls completeTask", async () => {
    const fetchMock = await renderDay([RECALL, LESSON], { [`POST ${completeUrl(LESSON.id)}`]: never });
    fireEvent.click(box(LESSON.title));
    expect(checked(LESSON.title)).toBe("true");
    expect(progress()).toContain("Study 75 of 85 min");
    expect(progress()).toContain("Tasks 1 of 2 done");
    await waitFor(() => expect(callsTo(fetchMock, "POST", completeUrl(LESSON.id))).toHaveLength(1));
    expect(callsTo(fetchMock, "POST", uncompleteUrl(LESSON.id))).toHaveLength(0);
  });

  it("unticking a done task calls uncompleteTask directly without a toast", async () => {
    const fetchMock = await renderDay([RECALL, DONE_NOTES], { [`POST ${uncompleteUrl(NOTES.id)}`]: () => json(NOTES) });
    fireEvent.click(box(NOTES.title));
    expect(checked(NOTES.title)).toBe("false");
    expect(progress()).toContain("Study 0 of 25 min");
    expect(progress()).toContain("Tasks 0 of 2 done");
    await waitFor(() => expect(callsTo(fetchMock, "POST", uncompleteUrl(NOTES.id))).toHaveLength(1));
    expect(callsTo(fetchMock, "POST", completeUrl(NOTES.id))).toHaveLength(0);
    expect(toast()).toBeNull();
  });

  it.each([
    ["tick", [RECALL, NOTES], completeUrl(NOTES.id), "false", "Tasks 0 of 2 done"],
    ["untick", [RECALL, DONE_NOTES], uncompleteUrl(NOTES.id), "true", "Tasks 1 of 2 done"],
  ])("a failed %s reverts the box and totals and shows an alert", async (_label, tasks, url, original, count) => {
    await renderDay(tasks, { [`POST ${url}`]: () => problem(500, "Internal Server Error") });
    fireEvent.click(box(NOTES.title));
    expect(await screen.findByRole("alert")).toBeDefined();
    expect(checked(NOTES.title)).toBe(original);
    expect(progress()).toContain(count);
    await waitFor(() => expect(toast()).toBeNull());
  });
});

describe("TodayPage: offline tick", () => {
  const offline = () => {
    throw new TypeError("Failed to fetch");
  };
  const savedOffline = () => screen.queryByText("Saved offline — will sync");

  afterEach(() => localStorage.removeItem("pgt-tick-queue"));

  it.each([
    ["tick", [RECALL, NOTES], completeUrl(NOTES.id), "true", "Tasks 1 of 2 done"],
    ["untick", [RECALL, DONE_NOTES], uncompleteUrl(NOTES.id), "false", "Tasks 0 of 2 done"],
  ])("an offline %s keeps the optimistic state and politely says it will sync", async (_label, tasks, url, state, count) => {
    await renderDay(tasks, { [`POST ${url}`]: offline });
    fireEvent.click(box(NOTES.title));
    const note = await screen.findByText("Saved offline — will sync");
    expect(note.closest('[aria-live="polite"]')).not.toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(checked(NOTES.title)).toBe(state);
    expect(progress()).toContain(count);
  });

  it("drops the offline note once the queued ticks sync", async () => {
    await renderDay([RECALL, NOTES], { [`POST ${completeUrl(NOTES.id)}`]: offline });
    fireEvent.click(box(NOTES.title));
    await screen.findByText("Saved offline — will sync");
    act(() => {
      window.dispatchEvent(new Event("pgt:tasks-changed"));
    });
    await waitFor(() => expect(savedOffline()).toBeNull());
  });
});

describe("TodayPage: undo toast", () => {
  const tickRecall = async () => {
    const fetchMock = await renderDay([RECALL, NOTES], {
      [`POST ${completeUrl(RECALL.id)}`]: () => json({ ...RECALL, status: "done", completedAt: "2026-11-30T03:00:00.000Z" }),
      [`POST ${uncompleteUrl(RECALL.id)}`]: () => json(RECALL),
    });
    fireEvent.click(box(RECALL.title));
    return fetchMock;
  };

  it("after ticking shows a polite 'Marked done' toast with Undo", async () => {
    await tickRecall();
    const message = await screen.findByText("Marked done");
    const region = message.closest('[aria-live="polite"]') as HTMLElement | null;
    expect(region).not.toBeNull();
    expect(within(region!).getByRole("button", { name: "Undo" })).toBeDefined();
  });

  it("Undo calls uncompleteTask, reverts the tick and closes the toast", async () => {
    const fetchMock = await tickRecall();
    await screen.findByText("Marked done");
    await waitFor(() => expect(callsTo(fetchMock, "POST", completeUrl(RECALL.id))).toHaveLength(1));
    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(checked(RECALL.title)).toBe("false");
    expect(progress()).toContain("Tasks 0 of 2 done");
    await waitFor(() => expect(callsTo(fetchMock, "POST", uncompleteUrl(RECALL.id))).toHaveLength(1));
    await waitFor(() => expect(toast()).toBeNull());
  });

  it("auto-dismisses after 5 seconds, not before", async () => {
    await renderDay([RECALL, NOTES], {
      [`POST ${completeUrl(RECALL.id)}`]: () => json({ ...RECALL, status: "done", completedAt: "2026-11-30T03:00:00.000Z" }),
    });
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    fireEvent.click(box(RECALL.title));
    await act(async () => {
      for (let i = 0; i < 10; i += 1) await Promise.resolve();
    });
    expect(toast()).not.toBeNull();
    act(() => vi.advanceTimersByTime(4900));
    expect(toast()).not.toBeNull();
    act(() => vi.advanceTimersByTime(200));
    vi.useRealTimers();
    await waitFor(() => expect(toast()).toBeNull());
    expect(checked(RECALL.title)).toBe("true");
  });
});

type MotionCase = [label: string, scene: Scene, motion: Motion, prefersReduced: boolean, variant: string | null];

const motionCases: MotionCase[] = [
  ["calm scene, full motion", "calm", "full", false, "burst"],
  ["seasonal scene, full motion", "seasonal", "full", false, "burst"],
  ["cosmos scene, full motion", "cosmos", "full", false, "shooting-star"],
  ["reduced motion setting", "calm", "reduced", false, null],
  ["motion off", "cosmos", "off", false, null],
  ["prefers-reduced-motion", "cosmos", "full", true, null],
];

describe("TodayPage: tick burst", () => {
  it.each(motionCases)("%s: ticking renders the expected burst variant or none", async (_label, scene, motion, prefersReduced, variant) => {
    stubReducedMotion(prefersReduced);
    storeTheme({ scene, motion });
    await renderDay([RECALL, LESSON], { [`POST ${completeUrl(LESSON.id)}`]: never });
    expect(burst()).toBeNull();
    fireEvent.click(box(LESSON.title));
    if (variant === null) {
      expect(burst()).toBeNull();
      return;
    }
    const element = burst()!;
    expect(element).not.toBeNull();
    expect(element.getAttribute("aria-hidden")).toBe("true");
    expect(element.getAttribute("data-variant")).toBe(variant);
    expect(box(LESSON.title).closest("li")!.contains(element)).toBe(true);
    expect(element.querySelectorAll("*").length).toBeGreaterThan(0);
    expect(animatesOnlyTransformAndOpacity(element)).toBe(true);
  });

  it("unticking does not burst", async () => {
    stubReducedMotion(false);
    await renderDay([RECALL, DONE_NOTES], { [`POST ${uncompleteUrl(NOTES.id)}`]: never });
    fireEvent.click(box(NOTES.title));
    expect(burst()).toBeNull();
  });

  it("the burst unmounts within a second", async () => {
    stubReducedMotion(false);
    await renderDay([RECALL, LESSON], { [`POST ${completeUrl(LESSON.id)}`]: never });
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    fireEvent.click(box(LESSON.title));
    expect(burst()).not.toBeNull();
    act(() => vi.advanceTimersByTime(1000));
    expect(burst()).toBeNull();
  });
});

describe("TodayPage: streak flame", () => {
  it("asks the server for the streak summary of today once and never for /activity", async () => {
    const fetchMock = await renderDay([RECALL]);
    await waitFor(() => expect(callsTo(fetchMock, "GET", SUMMARY_URL)).toHaveLength(1));
    expect(activityCalls(fetchMock)).toHaveLength(0);
  });

  it.each([
    ["a three-day run", [RECALL], 3],
    ["a one-day run", [RECALL], 1],
    ["today already done", [DONE_NOTES], 12],
  ])("%s shows the server's current streak", async (_label, tasks, current) => {
    await renderDay(tasks, { [`GET ${SUMMARY_URL}`]: () => json(streakOf(current)) });
    expect(await screen.findByRole("img", { name: `${current}-day streak` })).toBeDefined();
  });

  it("ticking and unticking a task shows the server's updated streak", async () => {
    let current = 3;
    await renderDay([RECALL, LESSON], {
      [`GET ${SUMMARY_URL}`]: () => json(streakOf(current)),
      [`POST ${completeUrl(LESSON.id)}`]: () => {
        current = 4;
        return json(doneJson(LESSON));
      },
      [`POST ${uncompleteUrl(LESSON.id)}`]: () => {
        current = 3;
        return json(LESSON);
      },
    });
    await screen.findByRole("img", { name: "3-day streak" });
    fireEvent.click(box(LESSON.title));
    expect(await screen.findByRole("img", { name: "4-day streak" })).toBeDefined();
    fireEvent.click(box(LESSON.title));
    expect(await screen.findByRole("img", { name: "3-day streak" })).toBeDefined();
  });

  it.each([
    ["a zero streak", () => json(streakOf(0))],
    ["server error", () => problem(500, "Internal Server Error")],
    ["not found for this user", () => problem(404, "Not Found")],
    ["malformed payload", () => json({ streak: { current: "many" } })],
  ])("%s hides the flame without an alert", async (_label, reply) => {
    await renderDay([RECALL], { [`GET ${SUMMARY_URL}`]: reply });
    await flushPromises();
    expect(anyStreak()).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it.each([
    ["full motion", "full", false, "true"],
    ["reduced setting", "reduced", false, "false"],
    ["motion off", "off", false, "false"],
    ["prefers-reduced-motion", "full", true, "false"],
  ] as const)("%s: the flame data-animated matches", async (_label, motion, prefersReduced, animated) => {
    stubReducedMotion(prefersReduced);
    storeTheme({ motion });
    await renderDay([RECALL], { [`GET ${SUMMARY_URL}`]: () => json(streakOf(2)) });
    expect((await screen.findByRole("img", { name: "2-day streak" })).getAttribute("data-animated")).toBe(animated);
  });
});

describe("TodayPage: all-done milestone", () => {
  const announcement = () => screen.queryByText("All done for today");
  const lastTick = (routes: Parameters<typeof stubFetch>[0] = {}) =>
    renderDay([DONE_NOTES, RECALL], { [`POST ${completeUrl(RECALL.id)}`]: () => json(doneJson(RECALL)), [`POST ${uncompleteUrl(RECALL.id)}`]: () => json(RECALL), ...routes });

  it.each(motionCases.map(([label, scene, motion, prefersReduced, variant]) => [label, scene, motion, prefersReduced, variant && (scene === "cosmos" ? "supernova" : "confetti")] as MotionCase))(
    "%s: finishing the last task plays the expected celebration and announces it",
    async (_label, scene, motion, prefersReduced, variant) => {
      stubReducedMotion(prefersReduced);
      storeTheme({ scene, motion });
      await lastTick();
      expect(confetti()).toBeNull();
      fireEvent.click(box(RECALL.title));
      const message = await screen.findByText("All done for today");
      expect(message.closest('[aria-live="polite"]')).not.toBeNull();
      if (variant === null) {
        expect(confetti()).toBeNull();
        return;
      }
      const element = confetti()!;
      expect(element).not.toBeNull();
      expect(element.getAttribute("aria-hidden")).toBe("true");
      expect(element.getAttribute("data-variant")).toBe(variant);
      const pieces = element.querySelectorAll("*").length;
      expect(pieces).toBeGreaterThan(0);
      expect(pieces).toBeLessThanOrEqual(60);
      expect(element.querySelector("canvas")).toBeNull();
      expect(animatesOnlyTransformAndOpacity(element)).toBe(true);
    },
  );

  it("remembers the celebration for the day in sessionStorage", async () => {
    stubReducedMotion(false);
    await lastTick();
    fireEvent.click(box(RECALL.title));
    await waitFor(() => expect(confetti()).not.toBeNull());
    expect(sessionStorage.getItem(`pgt-confetti:${TODAY}`)).not.toBeNull();
  });

  it("does not replay when the day was already celebrated this session", async () => {
    stubReducedMotion(false);
    sessionStorage.setItem(`pgt-confetti:${TODAY}`, "1");
    await lastTick();
    fireEvent.click(box(RECALL.title));
    await flushPromises();
    expect(confetti()).toBeNull();
  });

  it("a celebration from another day does not block today", async () => {
    stubReducedMotion(false);
    sessionStorage.setItem(`pgt-confetti:${addDays(TODAY, -1)}`, "1");
    await lastTick();
    fireEvent.click(box(RECALL.title));
    await waitFor(() => expect(confetti()).not.toBeNull());
  });

  it("plays once: untick and re-tick the last task does not replay", async () => {
    stubReducedMotion(false);
    await lastTick();
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    fireEvent.click(box(RECALL.title));
    expect(confetti()).not.toBeNull();
    act(() => vi.advanceTimersByTime(3000));
    expect(confetti()).toBeNull();
    fireEvent.click(box(RECALL.title));
    fireEvent.click(box(RECALL.title));
    expect(checked(RECALL.title)).toBe("true");
    expect(confetti()).toBeNull();
  });

  it.each([
    ["loading an already finished day", [DONE_NOTES], null],
    ["ticking with tasks still open", [RECALL, LESSON], RECALL.title],
    ["an empty day", [], null],
  ])("%s does not celebrate", async (_label, tasks, toTick) => {
    stubReducedMotion(false);
    await renderDay(tasks, { [`POST ${completeUrl(RECALL.id)}`]: never });
    if (toTick) fireEvent.click(box(toTick));
    await flushPromises();
    expect(confetti()).toBeNull();
    expect(announcement()).toBeNull();
  });
});

const revisionCard = () => within(screen.getByRole("region", { name: "Due for revision" }));

describe("TodayPage: parallel loading", () => {
  it("requests /today, /insights/summary and /tracks together while /today is still pending", async () => {
    const fetchMock = stubFetch({
      "GET /api/today": never,
      "GET /api/tracks": () => json([trackJson()]),
      [`GET ${SUMMARY_URL}`]: () => json(streakOf(0)),
      [`GET ${DUE_URL}`]: () => json(dueJson([])),
    });
    render(<TodayPage today={TODAY} />);
    await waitFor(() => {
      expect(callsTo(fetchMock, "GET", "/api/today")).toHaveLength(1);
      expect(callsTo(fetchMock, "GET", SUMMARY_URL)).toHaveLength(1);
      expect(callsTo(fetchMock, "GET", "/api/tracks")).toHaveLength(1);
    });
  });

  it("shows a busy card under the week strip while /today is pending, and none once loaded", async () => {
    stubFetch({
      "GET /api/today": never,
      "GET /api/tracks": () => json([trackJson()]),
      [`GET ${SUMMARY_URL}`]: () => json(streakOf(0)),
      [`GET ${DUE_URL}`]: () => json(dueJson([])),
    });
    render(<TodayPage today={TODAY} />);
    const busy = document.querySelector<HTMLElement>('.card[aria-busy="true"]');
    expect(busy).not.toBeNull();
    const week = screen.getByRole("list", { name: "Week" });
    expect(week.compareDocumentPosition(busy!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    cleanup();
    await renderDay([RECALL]);
    expect(document.querySelector('.card[aria-busy="true"]')).toBeNull();
  });

  it("takes the streak summary date from the today prop", async () => {
    const fetchMock = stubFetch({ "GET /api/today": never });
    render(<TodayPage today="2026-12-15" />);
    await waitFor(() => expect(callsTo(fetchMock, "GET", "/api/insights/summary?date=2026-12-15")).toHaveLength(1));
  });
});

describe("TodayPage: due for revision", () => {
  it("asks getDue for today", async () => {
    const fetchMock = await renderDay([RECALL]);
    await waitFor(() => expect(callsTo(fetchMock, "GET", DUE_URL)).toHaveLength(1));
  });

  it("shows the top 3 due cards with overdue ones first", async () => {
    await renderDay([RECALL], {
      [`GET ${DUE_URL}`]: () =>
        json(
          dueJson([
            cardJson("Heaps", TODAY),
            cardJson("Binary search", "2026-11-28"),
            cardJson("Tries", TODAY),
            cardJson("Graphs", "2026-11-29"),
            cardJson("Sorting", TODAY),
          ]),
        ),
    });
    await waitFor(() => expect(revisionCard().getAllByRole("listitem")).toHaveLength(3));
    const items = revisionCard().getAllByRole("listitem");
    expect(items[0]!.textContent).toContain("Binary search");
    expect(items[1]!.textContent).toContain("Graphs");
    expect(items[2]!.textContent).toContain("Heaps");
    expect(items[0]!.textContent).toMatch(/overdue/i);
    expect(items[2]!.textContent).not.toMatch(/overdue/i);
    expect(revisionCard().queryByText("Tries")).toBeNull();
  });

  it.each([
    ["nothing is due", () => json(dueJson([]))],
    ["getDue fails", () => problem(500, "Internal Server Error")],
  ])("shows an empty state when %s", async (_label, reply) => {
    await renderDay([RECALL], { [`GET ${DUE_URL}`]: reply });
    expect(await revisionCard().findByText(/nothing due/i)).toBeDefined();
    expect(revisionCard().queryAllByRole("listitem")).toHaveLength(0);
  });

  it("never shows hard-coded sample topics", async () => {
    await renderDay([RECALL], { [`GET ${DUE_URL}`]: () => json(dueJson([cardJson("Heaps", TODAY)])) });
    await revisionCard().findByText("Heaps", { exact: false });
    ["Binary search", "Normalization", "TCP handshake"].forEach((topic) => expect(screen.queryByText(topic, { exact: false })).toBeNull());
  });
});

const COURSE = taskJson({ id: "77777777-7777-4777-8777-777777777777", title: "AI course", minutes: 75, detail: "RAG foundations", position: 1 });
const MOCK = taskJson({ id: "88888888-8888-4888-8888-888888888888", title: "Mock interview", minutes: 45, plannedDate: "2026-12-01", detail: "Graphs and heaps" });
const dayUrl = (date: string) => `/api/tasks?from=${date}&to=${date}`;
const rangeJson = (date: string, tasks: TaskJson[]) => ({ days: [{ date, tasks }] });
const weekStrip = () => within(screen.getByRole("list", { name: "Week" }));
const dayButton = (name: string) => weekStrip().getByRole("button", { name });
const nextUp = () => within(screen.getByRole("region", { name: "Next up" }));
const row = (title: string) => within(box(title).closest("li") as HTMLElement);

const WEEK_LABELS = [
  ["Monday 30 November", "Mon", "30"],
  ["Tuesday 1 December", "Tue", "1"],
  ["Wednesday 2 December", "Wed", "2"],
  ["Thursday 3 December", "Thu", "3"],
  ["Friday 4 December", "Fri", "4"],
  ["Saturday 5 December", "Sat", "5"],
  ["Sunday 6 December", "Sun", "6"],
];

const renderOn = async (today: string, tasks: TaskJson[], routes: Parameters<typeof stubFetch>[0] = {}) => {
  const fetchMock = stubFetch({
    "GET /api/today": () => json(todayJson(tasks, today)),
    "GET /api/tracks": () => json([trackJson()]),
    [`GET /api/insights/summary?date=${today}`]: () => json(streakOf(0)),
    [`GET /api/revision/due?date=${today}`]: () => json({ date: today, due: [], cumulative: [], upcoming: [] }),
    ...routes,
  });
  render(<TodayPage today={today} />);
  await screen.findByRole("checkbox", { name: tasks[0]!.title });
  return fetchMock;
};

describe("TodayPage: week strip", () => {
  it.each([
    ["a Monday", "2026-11-30", 0],
    ["a Wednesday", "2026-12-02", 2],
    ["a Sunday", "2026-12-06", 6],
  ])("on %s lists Monday to Sunday of that week with today current and selected", async (_label, today, index) => {
    await renderOn(today, [{ ...RECALL, plannedDate: today }]);
    const buttons = weekStrip().getAllByRole("button");
    expect(buttons.map((b) => b.getAttribute("aria-label"))).toEqual(WEEK_LABELS.map(([full]) => full));
    buttons.forEach((b, i) => {
      const [, weekday, date] = WEEK_LABELS[i]!;
      expect(b.textContent).toMatch(new RegExp(`${weekday}\\s*${date}\\b`));
      expect(b.getAttribute("aria-current")).toBe(i === index ? "date" : null);
      expect(b.getAttribute("aria-pressed")).toBe(String(i === index));
    });
  });

  it("tapping another day loads it with one /tasks call, shows its tasks read-only, and Back to today returns", async () => {
    const fetchMock = await renderDay([RECALL, LESSON], { [`GET ${dayUrl("2026-12-01")}`]: () => json(rangeJson("2026-12-01", [MOCK])) });
    expect(screen.queryByRole("button", { name: "Back to today" })).toBeNull();
    fireEvent.click(dayButton("Tuesday 1 December"));
    expect(await screen.findByText("Mock interview")).toBeDefined();
    expect(screen.getByText("Graphs and heaps")).toBeDefined();
    expect(screen.getByText("Tue 1 Dec")).toBeDefined();
    expect(callsTo(fetchMock, "GET", dayUrl("2026-12-01"))).toHaveLength(1);
    expect(screen.queryAllByRole("checkbox")).toHaveLength(0);
    expect(dayButton("Tuesday 1 December").getAttribute("aria-pressed")).toBe("true");
    expect(dayButton("Monday 30 November").getAttribute("aria-pressed")).toBe("false");
    expect(dayButton("Monday 30 November").getAttribute("aria-current")).toBe("date");
    fireEvent.click(screen.getByRole("button", { name: "Back to today" }));
    expect(await screen.findByRole("checkbox", { name: RECALL.title })).toBeDefined();
    expect(screen.queryByText("Mock interview")).toBeNull();
    expect(dayButton("Monday 30 November").getAttribute("aria-pressed")).toBe("true");
    expect(screen.queryByRole("button", { name: "Back to today" })).toBeNull();
  });

  it("arrow keys move focus between days", async () => {
    await renderDay([RECALL], { [`GET ${dayUrl("2026-12-01")}`]: () => json(rangeJson("2026-12-01", [MOCK])) });
    dayButton("Monday 30 November").focus();
    fireEvent.keyDown(dayButton("Monday 30 November"), { key: "ArrowRight" });
    expect(document.activeElement).toBe(dayButton("Tuesday 1 December"));
    fireEvent.keyDown(dayButton("Tuesday 1 December"), { key: "ArrowLeft" });
    expect(document.activeElement).toBe(dayButton("Monday 30 November"));
  });
});

describe("TodayPage: next up", () => {
  it.each([
    ["the first task when none are done", [RECALL, LESSON], "Active recall", "10 min"],
    ["the first open task after done ones", [DONE_NOTES, COURSE, RECALL], "AI course", "75 min"],
  ])("shows %s", async (_label, tasks, title, minutes) => {
    await renderDay(tasks);
    expect(nextUp().getByText(title)).toBeDefined();
    expect(nextUp().getByText(minutes)).toBeDefined();
    expect(nextUp().getByRole("button", { name: "Done" })).toBeDefined();
  });

  it("shows the task's detail and resource", async () => {
    await renderDay([DONE_NOTES, COURSE, RECALL]);
    expect(nextUp().getByText("RAG foundations")).toBeDefined();
    expect(nextUp().getByText("Padho with Pratyush · AI Engineer")).toBeDefined();
  });

  it("Done completes the task like the tick and moves on to the next open one", async () => {
    const fetchMock = await renderDay([COURSE, RECALL], { [`POST ${completeUrl(COURSE.id)}`]: () => json(doneJson(COURSE)) });
    fireEvent.click(nextUp().getByRole("button", { name: "Done" }));
    expect(checked(COURSE.title)).toBe("true");
    await waitFor(() => expect(callsTo(fetchMock, "POST", completeUrl(COURSE.id))).toHaveLength(1));
    expect(nextUp().getByText("Active recall")).toBeDefined();
    expect(nextUp().queryByText("AI course")).toBeNull();
  });

  it("when every task is done says so without a Done button", async () => {
    await renderDay([DONE_NOTES]);
    expect(nextUp().getByText("Nothing left for today")).toBeDefined();
    expect(nextUp().queryByRole("button", { name: "Done" })).toBeNull();
  });
});

describe("TodayPage: timeline rows", () => {
  it("each row shows its detail and resource when present and done rows stay dimmed", async () => {
    await renderDay([COURSE, LESSON, DONE_NOTES]);
    expect(row(COURSE.title).getByText("RAG foundations")).toBeDefined();
    expect(row(COURSE.title).getByText("Padho with Pratyush · AI Engineer")).toBeDefined();
    expect(row(LESSON.title).queryByText("Padho with Pratyush · AI Engineer")).toBeNull();
    expect((box(NOTES.title).closest("li") as HTMLElement).querySelector(".is-done")).not.toBeNull();
    expect((box(COURSE.title).closest("li") as HTMLElement).querySelector(".is-done")).toBeNull();
  });
});
