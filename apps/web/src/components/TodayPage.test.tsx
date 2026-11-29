import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { TodayPage } from "./TodayPage";
import { callsTo, json, never, problem, stubFetch, taskJson, todayJson, trackJson, type TaskJson } from "../lib/fetch-stub.fixture";

const RECALL = taskJson({ id: "44444444-4444-4444-8444-444444444444", title: "Active recall", minutes: 10, startLocal: "07:00" });
const LESSON = taskJson({ id: "55555555-5555-4555-8555-555555555555", title: "Course lesson", minutes: 75, startLocal: "08:00", position: 1 });
const NOTES = taskJson({ id: "66666666-6666-4666-8666-666666666666", title: "Write notes", minutes: 15, position: 2 });
const DONE_NOTES: TaskJson = { ...NOTES, status: "done", completedAt: "2026-11-30T03:00:00.000Z" };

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
    ...routes,
  });
  render(<TodayPage />);
  if (tasks.length) await screen.findByRole("checkbox", { name: tasks[0]!.title });
  else await screen.findByText("Nothing planned today");
  return fetchMock;
};

afterEach(() => {
  vi.useRealTimers();
  cleanup();
  vi.unstubAllGlobals();
});

describe("TodayPage: loading", () => {
  it("lists today's tasks in server order as checkboxes named by title with minutes", async () => {
    const fetchMock = await renderDay([RECALL, LESSON, NOTES]);
    expect(callsTo(fetchMock, "GET", "/api/today")).toHaveLength(1);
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
    ["nothing done", [RECALL, LESSON, NOTES], "Study 0 of 100 min", "Tasks 0 of 3 done"],
    ["one done", [RECALL, LESSON, DONE_NOTES], "Study 15 of 100 min", "Tasks 1 of 3 done"],
    ["single task", [LESSON], "Study 0 of 75 min", "Tasks 0 of 1 done"],
  ])("rings show totals from the response: %s", async (_label, tasks, study, count) => {
    await renderDay(tasks);
    expect(progress()).toContain(study);
    expect(progress()).toContain(count);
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
    render(<TodayPage />);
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
    render(<TodayPage />);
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
    render(<TodayPage />);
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
