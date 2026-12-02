import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { RoadmapEditor } from "./RoadmapEditor";
import { addDays, callsTo, json, listenForTasksChanged, planJson, problem, stubFetch, taskJson, trackJson } from "../lib/fetch-stub.fixture";

type Routes = Parameters<typeof stubFetch>[0];
type Plan = ReturnType<typeof planJson>;

const WEEK1 = "2026-11-30";
const RECALL = taskJson({ id: "44444444-4444-4444-8444-444444444444", title: "Active recall", minutes: 30, plannedDate: WEEK1 });
const LESSON = taskJson({ id: "55555555-5555-4555-8555-555555555555", title: "Course lesson", minutes: 75, plannedDate: "2026-12-01", position: 1 });
const SECOND_TRACK = "33333333-3333-4333-8333-333333333333";

const noContent = () => new Response(null, { status: 204 });
const tasksUrl = (start: string) => `/api/tasks?from=${start}&to=${addDays(start, 6)}`;
const weekDays = (start: string, tasks = [RECALL, LESSON]) =>
  json({ days: Array.from({ length: 7 }, (_, d) => addDays(start, d)).map((date) => ({ date, tasks: tasks.filter((t) => t.plannedDate === date) })) });

const withPlan = (change: (plan: Plan) => void) => {
  const plan = planJson();
  change(plan);
  return plan;
};

const planRoutes = (routes: Routes = {}): Routes => ({
  "GET /api/plan": () => json(planJson()),
  "GET /api/tracks": () => json([trackJson(), trackJson({ id: SECOND_TRACK, name: "Guitar" })]),
  [`GET ${tasksUrl(WEEK1)}`]: () => weekDays(WEEK1),
  ...routes,
});

const renderEditor = async (routes: Routes = {}) => {
  const fetchMock = stubFetch(planRoutes(routes));
  render(<RoadmapEditor />);
  await screen.findByRole("region", { name: "Plan details" });
  return fetchMock;
};

const renderEmpty = async (routes: Routes = {}) => {
  const fetchMock = stubFetch({ "GET /api/plan": () => problem(404, "Not Found"), ...routes });
  render(<RoadmapEditor />);
  await screen.findByRole("button", { name: "Use the starter roadmap" });
  return fetchMock;
};

const editor = () => within(screen.getByRole("region", { name: "Customize roadmap" }));
const details = () => within(screen.getByRole("region", { name: "Plan details" }));
const phase = (n: number) => within(screen.getByRole("region", { name: `Phase ${n}` }));
const type = (field: HTMLElement, value: string) => fireEvent.change(field, { target: { value } });
const press = (button: HTMLElement) => {
  button.focus();
  fireEvent.click(button);
};
const saved = () => screen.findByRole("status");
const expectSaved = async (keepFocusOn: HTMLElement) => {
  expect((await saved()).textContent).toContain("Saved");
  expect(document.activeElement).toBe(keepFocusOn);
};

const expandWeek1 = async () => {
  fireEvent.click(screen.getByRole("button", { name: "Show tasks for week 1" }));
  return within(await screen.findByRole("list", { name: "Week 1 tasks" }));
};

const taskRow = async (title: string) => {
  const list = await expandWeek1();
  const row = list.getAllByRole("listitem").find((li) => (within(li).getByLabelText("Title") as HTMLInputElement).value === title);
  expect(row).toBeDefined();
  return within(row!);
};

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("RoadmapEditor: no plan yet", () => {
  it("offers the starter roadmap and a blank start with start date and week count", async () => {
    await renderEmpty();
    expect(editor().getByRole("button", { name: "Use the starter roadmap" })).toBeDefined();
    expect(editor().getByRole("button", { name: "Start blank" })).toBeDefined();
    expect((editor().getByLabelText("Start date") as HTMLInputElement).type).toBe("date");
    expect((editor().getByLabelText("Number of weeks") as HTMLInputElement).type).toBe("number");
    expect(screen.queryByRole("region", { name: "Plan details" })).toBeNull();
  });

  it.each([
    ["Use the starter roadmap", { template: "default", startDate: "2026-12-07" }],
    ["Start blank", { template: "blank", startDate: "2026-12-07", weeks: 12 }],
  ])("%s posts %j, shows the plan and tells other pages", async (choice, body) => {
    let seeded = false;
    const fetchMock = await renderEmpty({
      ...planRoutes(),
      "GET /api/plan": () => (seeded ? json(planJson()) : problem(404, "Not Found")),
      "POST /api/plan/seed": () => {
        seeded = true;
        return json(planJson(), 201);
      },
    });
    const changed = listenForTasksChanged();
    type(screen.getByLabelText("Start date"), "2026-12-07");
    type(screen.getByLabelText("Number of weeks"), "12");
    fireEvent.click(screen.getByRole("button", { name: choice }));
    expect(await screen.findByRole("region", { name: "Plan details" })).toBeDefined();
    expect(callsTo(fetchMock, "POST", "/api/plan/seed").map((r) => r.body)).toEqual([body]);
    expect(changed).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("button", { name: "Use the starter roadmap" })).toBeNull();
  });
});

describe("RoadmapEditor: how this works", () => {
  it.each([
    ["with no plan", renderEmpty],
    ["with a plan", renderEditor],
  ])("shows a three-step note %s", async (_label, renderIt) => {
    await renderIt();
    expect(within(screen.getByRole("list", { name: "How this works" })).getAllByRole("listitem")).toHaveLength(3);
  });
});

describe("RoadmapEditor: plan details", () => {
  it("prefills name, start date and minutes per day", async () => {
    await renderEditor();
    expect((details().getByLabelText("Name") as HTMLInputElement).value).toBe("Job-switch roadmap");
    expect((details().getByLabelText("Start date") as HTMLInputElement).value).toBe("2026-11-30");
    expect((details().getByLabelText("Minutes per day") as HTMLInputElement).value).toBe("120");
  });

  it.each([
    ["Name", "My roadmap", { name: "My roadmap" }, (p: Plan) => { p.plan.name = "My roadmap"; }],
    ["Start date", "2026-12-14", { startDate: "2026-12-14" }, (p: Plan) => { p.plan.startDate = "2026-12-14"; }],
    ["Minutes per day", "90", { dailyCapacityMin: 90 }, (p: Plan) => { p.plan.dailyCapacityMin = 90; }],
  ])("changing %s sends only that field, shows Saved and keeps focus", async (label, value, body, change) => {
    const fetchMock = await renderEditor({ "PATCH /api/plan": () => json(withPlan(change)) });
    const changed = listenForTasksChanged();
    type(details().getByLabelText(label), value);
    const save = details().getByRole("button", { name: "Save" });
    press(save);
    await expectSaved(save);
    expect(callsTo(fetchMock, "PATCH", "/api/plan").map((r) => r.body)).toEqual([body]);
    expect((details().getByLabelText(label) as HTMLInputElement).value).toBe(value);
    expect(changed).toHaveBeenCalledTimes(1);
  });

  it("sends nothing when no field changed", async () => {
    const fetchMock = await renderEditor({ "PATCH /api/plan": () => json(planJson()) });
    fireEvent.click(details().getByRole("button", { name: "Save" }));
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(callsTo(fetchMock, "PATCH", "/api/plan")).toHaveLength(0);
  });
});

describe("RoadmapEditor: phases", () => {
  it.each([1, 2, 3, 4])("phase %i shows its name, targets and checkpoint for editing", async (n) => {
    await renderEditor();
    const expected = planJson().phases[n - 1]!;
    expect((phase(n).getByLabelText("Name") as HTMLInputElement).value).toBe(expected.name);
    expect((phase(n).getByLabelText("Targets") as HTMLInputElement).value).toBe(expected.targets);
    expect((phase(n).getByLabelText("Checkpoint") as HTMLInputElement).value).toBe(expected.checkpoint);
  });

  it.each([
    ["Name", "Basics", { name: "Basics" }],
    ["Targets", "Arrays and strings", { targets: "Arrays and strings" }],
    ["Checkpoint", "Mock interview", { checkpoint: "Mock interview" }],
  ])("editing %s on phase 2 sends PATCH and shows Saved", async (label, value, body) => {
    const fetchMock = await renderEditor({
      "PATCH /api/plan/phases/2": () => json(withPlan((p) => Object.assign(p.phases[1]!, body))),
    });
    const changed = listenForTasksChanged();
    type(phase(2).getByLabelText(label), value);
    const save = phase(2).getByRole("button", { name: "Save" });
    press(save);
    await expectSaved(save);
    expect(callsTo(fetchMock, "PATCH", "/api/plan/phases/2").map((r) => r.body)).toEqual([body]);
    expect(changed).toHaveBeenCalledTimes(1);
  });
});

describe("RoadmapEditor: weeks", () => {
  it.each([1, 17, 34])("week %i has an editable topics field", async (n) => {
    await renderEditor();
    expect((screen.getByLabelText(`Week ${n} topics`) as HTMLInputElement).value).toBe(`Topics for week ${n}`);
  });

  it("saving a week's topics sends PATCH and shows Saved", async () => {
    const fetchMock = await renderEditor({
      "PATCH /api/plan/weeks/2": () => json(withPlan((p) => (p.weeks[1]!.topics = "Trees"))),
    });
    const changed = listenForTasksChanged();
    type(screen.getByLabelText("Week 2 topics"), "Trees");
    const save = screen.getByRole("button", { name: "Save week 2 topics" });
    press(save);
    await expectSaved(save);
    expect(callsTo(fetchMock, "PATCH", "/api/plan/weeks/2").map((r) => r.body)).toEqual([{ topics: "Trees" }]);
    expect((screen.getByLabelText("Week 2 topics") as HTMLInputElement).value).toBe("Trees");
    expect(changed).toHaveBeenCalledTimes(1);
  });

  it("Add week posts the new topics and shows week 35", async () => {
    const added = withPlan((p) => p.weeks.push({ weekNo: 35, phaseNumber: 4, startDate: addDays(WEEK1, 34 * 7), topics: "Graphs", totalTasks: 0, doneTasks: 0 }));
    const fetchMock = await renderEditor({ "POST /api/plan/weeks": () => json(added, 201) });
    const changed = listenForTasksChanged();
    type(screen.getByLabelText("New week topics"), "Graphs");
    fireEvent.click(screen.getByRole("button", { name: "Add week" }));
    expect(((await screen.findByLabelText("Week 35 topics")) as HTMLInputElement).value).toBe("Graphs");
    expect(callsTo(fetchMock, "POST", "/api/plan/weeks").map((r) => r.body)).toEqual([{ topics: "Graphs" }]);
    expect(changed).toHaveBeenCalledTimes(1);
  });

  it("Delete week asks first and deletes only after confirming", async () => {
    const after = withPlan((p) => {
      p.weeks = p.weeks.filter((w) => w.weekNo !== 34);
    });
    const fetchMock = await renderEditor({ "DELETE /api/plan/weeks/34": () => json(after) });
    const changed = listenForTasksChanged();
    const confirmSpy = vi.spyOn(window, "confirm");
    fireEvent.click(screen.getByRole("button", { name: "Delete week 34…" }));
    expect(confirmSpy).not.toHaveBeenCalled();
    expect(callsTo(fetchMock, "DELETE", "/api/plan/weeks/34")).toHaveLength(0);
    fireEvent.click(await screen.findByRole("button", { name: "Yes, delete week 34" }));
    await waitFor(() => expect(screen.queryByLabelText("Week 34 topics")).toBeNull());
    expect(callsTo(fetchMock, "DELETE", "/api/plan/weeks/34")).toHaveLength(1);
    expect(changed).toHaveBeenCalledTimes(1);
    confirmSpy.mockRestore();
  });

  it("cancelling Delete week does nothing", async () => {
    const fetchMock = await renderEditor({ "DELETE /api/plan/weeks/34": () => json(planJson()) });
    fireEvent.click(screen.getByRole("button", { name: "Delete week 34…" }));
    fireEvent.click(await screen.findByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("button", { name: "Yes, delete week 34" })).toBeNull();
    expect(screen.getByLabelText("Week 34 topics")).toBeDefined();
    expect(fetchMock.mock.calls.filter(([, init]) => (init as RequestInit | undefined)?.method === "DELETE")).toHaveLength(0);
  });
});

describe("RoadmapEditor: tasks", () => {
  it("expanding a week lists its tasks with editable title, minutes and day", async () => {
    await renderEditor();
    const list = await expandWeek1();
    const rows = list.getAllByRole("listitem");
    expect(rows).toHaveLength(2);
    const first = within(rows[0]!);
    expect((first.getByLabelText("Title") as HTMLInputElement).value).toBe("Active recall");
    expect((first.getByLabelText("Minutes") as HTMLInputElement).value).toBe("30");
    expect((first.getByLabelText("Day") as HTMLInputElement).value).toBe(WEEK1);
    expect(first.getByRole("button", { name: "Delete" })).toBeDefined();
    expect(screen.getByRole("button", { name: "Show tasks for week 1" }).getAttribute("aria-expanded")).toBe("true");
  });

  it.each([
    ["Title", "Spaced recall", { title: "Spaced recall" }],
    ["Minutes", "45", { minutes: 45 }],
    ["Day", "2026-12-02", { plannedDate: "2026-12-02" }],
  ])("editing a task's %s sends PATCH with only that field", async (label, value, body) => {
    const fetchMock = await renderEditor({ [`PATCH /api/tasks/${RECALL.id}`]: () => json({ ...RECALL, ...body }) });
    const changed = listenForTasksChanged();
    const row = await taskRow("Active recall");
    type(row.getByLabelText(label), value);
    const save = row.getByRole("button", { name: "Save" });
    press(save);
    await expectSaved(save);
    expect(callsTo(fetchMock, "PATCH", `/api/tasks/${RECALL.id}`).map((r) => r.body)).toEqual([body]);
    expect(changed).toHaveBeenCalledTimes(1);
  });

  it("Delete removes the task", async () => {
    const fetchMock = await renderEditor({ [`DELETE /api/tasks/${LESSON.id}`]: noContent });
    const changed = listenForTasksChanged();
    const row = await taskRow("Course lesson");
    fireEvent.click(row.getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(within(screen.getByRole("list", { name: "Week 1 tasks" })).getAllByRole("listitem")).toHaveLength(1));
    expect(callsTo(fetchMock, "DELETE", `/api/tasks/${LESSON.id}`)).toHaveLength(1);
    expect(changed).toHaveBeenCalledTimes(1);
  });

  it("Add task posts to the create-task endpoint with the first track and lists it", async () => {
    const created = taskJson({ id: "88888888-8888-4888-8888-888888888888", title: "Mock interview", minutes: 60, plannedDate: "2026-12-03" });
    const fetchMock = await renderEditor({ "POST /api/tasks": () => json(created, 201) });
    const changed = listenForTasksChanged();
    await expandWeek1();
    type(screen.getByLabelText("New task title"), "Mock interview");
    type(screen.getByLabelText("New task minutes"), "60");
    type(screen.getByLabelText("New task day"), "2026-12-03");
    fireEvent.click(screen.getByRole("button", { name: "Add task" }));
    await waitFor(() => expect(within(screen.getByRole("list", { name: "Week 1 tasks" })).getAllByRole("listitem")).toHaveLength(3));
    expect(callsTo(fetchMock, "POST", "/api/tasks").map((r) => r.body)).toEqual([
      { trackId: trackJson().id, title: "Mock interview", minutes: 60, plannedDate: "2026-12-03" },
    ]);
    expect(changed).toHaveBeenCalledTimes(1);
  });

  it("New task day defaults to the week's first day", async () => {
    await renderEditor();
    await expandWeek1();
    expect((screen.getByLabelText("New task day") as HTMLInputElement).value).toBe(WEEK1);
  });
});

describe("RoadmapEditor: start over", () => {
  it("asks first, naming the plan, weeks and tasks that will be deleted", async () => {
    const fetchMock = await renderEditor({ "DELETE /api/plan": noContent });
    fireEvent.click(screen.getByRole("button", { name: "Start over…" }));
    const confirmButton = await screen.findByRole("button", { name: "Yes, start over" });
    const prompt = confirmButton.closest("[role='alertdialog'], [role='group'], form, section, div")!.textContent ?? "";
    expect(prompt).toContain("Job-switch roadmap");
    expect(prompt).toContain("34 weeks");
    expect(prompt).toContain("850 tasks");
    expect(callsTo(fetchMock, "DELETE", "/api/plan")).toHaveLength(0);
  });

  it("confirming deletes the plan and shows the no-plan choices", async () => {
    let deleted = false;
    const fetchMock = await renderEditor({
      "GET /api/plan": () => (deleted ? problem(404, "Not Found") : json(planJson())),
      "DELETE /api/plan": () => {
        deleted = true;
        return noContent();
      },
    });
    const changed = listenForTasksChanged();
    fireEvent.click(screen.getByRole("button", { name: "Start over…" }));
    fireEvent.click(await screen.findByRole("button", { name: "Yes, start over" }));
    expect(await screen.findByRole("button", { name: "Use the starter roadmap" })).toBeDefined();
    expect(screen.getByRole("button", { name: "Start blank" })).toBeDefined();
    expect(screen.queryByRole("region", { name: "Plan details" })).toBeNull();
    expect(callsTo(fetchMock, "DELETE", "/api/plan")).toHaveLength(1);
    expect(changed).toHaveBeenCalledTimes(1);
  });

  it("cancelling keeps the plan", async () => {
    const fetchMock = await renderEditor({ "DELETE /api/plan": noContent });
    fireEvent.click(screen.getByRole("button", { name: "Start over…" }));
    fireEvent.click(await screen.findByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("button", { name: "Yes, start over" })).toBeNull();
    expect(screen.getByRole("region", { name: "Plan details" })).toBeDefined();
    expect(callsTo(fetchMock, "DELETE", "/api/plan")).toHaveLength(0);
  });
});

describe("RoadmapEditor: errors", () => {
  it("shows a generic alert when the plan fails to load", async () => {
    stubFetch({ "GET /api/plan": () => problem(500, "Internal Server Error") });
    render(<RoadmapEditor />);
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).not.toContain("Internal Server Error");
    expect(screen.queryByRole("button", { name: "Use the starter roadmap" })).toBeNull();
  });

  it("shows a generic alert when seeding fails", async () => {
    await renderEmpty({ "POST /api/plan/seed": () => problem(500, "Internal Server Error") });
    fireEvent.click(screen.getByRole("button", { name: "Start blank" }));
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).not.toContain("Internal Server Error");
  });

  it.each([
    ["plan details", "PATCH /api/plan", 500, () => type(details().getByLabelText("Name"), "X"), () => details().getByRole("button", { name: "Save" })],
    ["a phase", "PATCH /api/plan/phases/1", 500, () => type(phase(1).getByLabelText("Name"), "X"), () => phase(1).getByRole("button", { name: "Save" })],
    ["a week", "PATCH /api/plan/weeks/1", 404, () => type(screen.getByLabelText("Week 1 topics"), "X"), () => screen.getByRole("button", { name: "Save week 1 topics" })],
    ["adding a week", "POST /api/plan/weeks", 500, () => type(screen.getByLabelText("New week topics"), "X"), () => screen.getByRole("button", { name: "Add week" })],
  ])("a failed save of %s shows a generic alert, no Saved, no refresh", async (_label, route, status, edit, button) => {
    await renderEditor({ [route]: () => problem(status, "Server said no") });
    const changed = listenForTasksChanged();
    edit();
    fireEvent.click(button());
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).not.toContain("Server said no");
    expect(screen.queryByText("Saved")).toBeNull();
    expect(changed).not.toHaveBeenCalled();
  });

  it.each([
    ["editing", "PATCH", (row: ReturnType<typeof within>) => (type(row.getByLabelText("Title"), "X"), fireEvent.click(row.getByRole("button", { name: "Save" })))],
    ["deleting", "DELETE", (row: ReturnType<typeof within>) => fireEvent.click(row.getByRole("button", { name: "Delete" }))],
  ])("%s a task that is not yours (404) shows a generic alert and keeps the row", async (_label, method, act) => {
    await renderEditor({ [`${method} /api/tasks/${RECALL.id}`]: () => problem(404, "Not Found") });
    const changed = listenForTasksChanged();
    act(await taskRow("Active recall"));
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).not.toContain("Not Found");
    expect(within(screen.getByRole("list", { name: "Week 1 tasks" })).getAllByRole("listitem")).toHaveLength(2);
    expect(changed).not.toHaveBeenCalled();
  });

  it("a failed start over shows a generic alert and keeps the plan", async () => {
    await renderEditor({ "DELETE /api/plan": () => problem(500, "Internal Server Error") });
    fireEvent.click(screen.getByRole("button", { name: "Start over…" }));
    fireEvent.click(await screen.findByRole("button", { name: "Yes, start over" }));
    expect((await screen.findByRole("alert")).textContent).not.toContain("Internal Server Error");
    expect(screen.getByRole("region", { name: "Plan details" })).toBeDefined();
  });
});
