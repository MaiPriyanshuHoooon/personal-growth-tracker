import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { PlanPage } from "./PlanPage";
import { addDays, callsTo, json, listenForTasksChanged, never, planJson, problem, stubFetch, taskJson, type TaskJson } from "../lib/fetch-stub.fixture";

const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const MON = "2026-11-30";

const RECALL = taskJson({ id: "44444444-4444-4444-8444-444444444444", title: "Active recall", minutes: 10, plannedDate: MON });
const NOTES = taskJson({ id: "66666666-6666-4666-8666-666666666666", title: "Write notes", minutes: 15, plannedDate: MON, position: 1 });
const LESSON = taskJson({ id: "55555555-5555-4555-8555-555555555555", title: "Course lesson", minutes: 75, plannedDate: "2026-12-01", detail: "APIs" });

type Routes = Parameters<typeof stubFetch>[0];

const weekUrl = (start: string) => `/api/tasks?from=${start}&to=${addDays(start, 6)}`;

const dayRoutes = (tasksOn: (date: string) => TaskJson[]): Routes =>
  Object.fromEntries(
    Array.from({ length: 34 }, (_, i) => addDays(MON, i * 7)).map((start) => [
      `GET ${weekUrl(start)}`,
      () => json({ days: Array.from({ length: 7 }, (_, d) => addDays(start, d)).map((date) => ({ date, tasks: tasksOn(date) })) }),
    ]),
  );

const byDate = (tasks: TaskJson[]) => (date: string) => tasks.filter((t) => t.plannedDate === date);

const renderPlan = async ({ today = MON, tasks = [RECALL, NOTES, LESSON], routes = {} }: { today?: string; tasks?: TaskJson[]; routes?: Routes } = {}) => {
  const fetchMock = stubFetch({ "GET /api/plan": () => json(planJson()), ...dayRoutes(byDate(tasks)), ...routes });
  render(<PlanPage today={today} />);
  await screen.findByRole("navigation", { name: "Roadmap pages" });
  return fetchMock;
};

const tabFor = (weekday: string) => roadmap().getByRole("tab", { name: new RegExp(`^${weekday},`) });
const column = (weekday: string) => {
  fireEvent.click(tabFor(weekday));
  return within(roadmap().getByRole("tabpanel"));
};
const selectedTab = () => roadmap().getAllByRole("tab").find((tab) => tab.getAttribute("aria-selected") === "true")!;
const timeIn = (scope: HTMLElement) => scope.querySelector("time")?.getAttribute("datetime");
const roadmap = () => within(screen.getByRole("region", { name: "Roadmap" }));
const weekStartOf = (weekNo: number) => addDays(MON, (weekNo - 1) * 7);
const moveUrl = (id: string) => `/api/tasks/${id}/move`;
const openMenu = (title: string) => fireEvent.click(screen.getByRole("button", { name: `Move ${title}` }));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("PlanPage: empty state", () => {
  it("offers to load the roadmap when there is no plan, then seeds and shows it", async () => {
    let seeded = false;
    const fetchMock = stubFetch({
      "GET /api/plan": () => (seeded ? json(planJson()) : problem(404, "Not Found")),
      "POST /api/plan/seed": () => {
        seeded = true;
        return json(planJson(), 201);
      },
      ...dayRoutes(byDate([RECALL])),
    });
    render(<PlanPage today={MON} />);
    const load = await screen.findByRole("button", { name: "Load my 34-week roadmap" });
    expect(screen.queryByRole("navigation", { name: "Roadmap pages" })).toBeNull();
    fireEvent.click(load);
    expect(await screen.findByRole("navigation", { name: "Roadmap pages" })).toBeDefined();
    expect(callsTo(fetchMock, "POST", "/api/plan/seed")).toHaveLength(1);
    expect(screen.getByText("Phase 1 · AI engineering")).toBeDefined();
    expect(await column("Monday").findByText("Active recall")).toBeDefined();
    expect(screen.queryByRole("button", { name: "Load my 34-week roadmap" })).toBeNull();
  });

  it.each([
    ["the plan fails to load", { "GET /api/plan": () => problem(500, "Internal Server Error") }, false],
    ["seeding fails", { "GET /api/plan": () => problem(404, "Not Found"), "POST /api/plan/seed": () => problem(500, "Internal Server Error") }, true],
  ])("shows an alert when %s", async (_label, routes, clickLoad) => {
    stubFetch(routes);
    render(<PlanPage today={MON} />);
    if (clickLoad) fireEvent.click(await screen.findByRole("button", { name: "Load my 34-week roadmap" }));
    expect(await screen.findByRole("alert")).toBeDefined();
    expect(screen.queryByRole("navigation", { name: "Roadmap pages" })).toBeNull();
  });
});

describe("PlanPage: one roadmap card", () => {
  it("has one card with no Roadmap title, no Week view card, no phase block and one day panel", async () => {
    await renderPlan();
    expect(screen.queryByRole("region", { name: "Week view" })).toBeNull();
    expect(screen.getAllByRole("region", { name: "Roadmap" })).toHaveLength(1);
    expect(roadmap().queryByRole("heading", { name: "Roadmap" })).toBeNull();
    expect(roadmap().queryByRole("list", { name: /topics|resources|Checkpoints/ })).toBeNull();
    expect(roadmap().queryByText("Topics for week 1", { exact: false })).toBeNull();
    expect(roadmap().queryByText("Targets", { exact: false })).toBeNull();
    expect(roadmap().getAllByRole("tabpanel")).toHaveLength(1);
  });

  it.each([
    [1, "AI engineering", MON],
    [2, "DSA, backend, design", "2027-01-04"],
    [3, "Depth and project", "2027-03-29"],
    [4, "Interview sprint", "2027-05-31"],
  ])("phase %i %s shows as one line above the card for a week inside it (%s)", async (number, name, today) => {
    await renderPlan({ today });
    const line = screen.getByText(`Phase ${number} · ${name}`);
    expect(line.classList.contains("t-subhead")).toBe(true);
    expect(roadmap().queryByText(`Phase ${number}`, { exact: false })).toBeNull();
    expect(screen.queryAllByText(/^Phase \d+ · /)).toHaveLength(1);
  });

  it.each([
    ["the first day", MON, 1, 1],
    ["a Wednesday in week 2", "2026-12-09", 2, 2],
    ["a Sunday ending week 5", "2027-01-03", 5, 5],
    ["the last day", "2027-07-25", 34, 34],
    ["before the plan starts", "2026-11-01", 1, null],
    ["after the plan ends", "2027-08-10", 34, null],
  ])("on %s (%s) shows week %i and marks this week as %s", async (_label, today, selected, current) => {
    await renderPlan({ today });
    expect(roadmap().getByText(`Week ${selected} of 34`)).toBeDefined();
    const heading = roadmap().getByRole("heading", { name: `Week ${selected}` });
    expect(heading.classList.contains("t-title3")).toBe(true);
    expect(heading.getAttribute("aria-current")).toBe(current === null ? null : "date");
  });
});

describe("PlanPage: no weeks", () => {
  it("shows an empty state instead of crashing when every phase was deleted", async () => {
    stubFetch({ "GET /api/plan": () => json({ ...planJson(), phases: [], weeks: [], checkpoints: [], progress: { totalTasks: 0, doneTasks: 0 } }) });
    render(<PlanPage today={MON} />);
    expect(await screen.findByText("No weeks yet. Add one in Customize.")).toBeDefined();
  });
});

describe("PlanPage: pagination", () => {
  const names = ["First week", "Previous week", "Next week", "Last week"];
  const isDisabled = (name: string) => roadmap().getByRole("button", { name }).hasAttribute("disabled");

  it("is a navigation named Roadmap pages with First, Previous, Next and Last", async () => {
    await renderPlan();
    const nav = within(screen.getByRole("navigation", { name: "Roadmap pages" }));
    expect(nav.getAllByRole("button").map((b) => b.getAttribute("aria-label"))).toEqual(names);
    expect(nav.getByText("Week 1 of 34")).toBeDefined();
  });

  it.each([
    ["the first week", MON, ["First week", "Previous week"], ["Next week", "Last week"]],
    ["the last week", "2027-07-25", ["Next week", "Last week"], ["First week", "Previous week"]],
    ["a middle week", "2026-12-09", [], names],
  ])("on %s disables %j and enables %j", async (_label, today, disabled, enabled) => {
    await renderPlan({ today, tasks: [] });
    disabled.forEach((name) => expect(isDisabled(name)).toBe(true));
    enabled.forEach((name) => expect(isDisabled(name)).toBe(false));
  });

  it.each([
    ["Next week", MON, 2],
    ["Last week", MON, 34],
    ["Previous week", "2026-12-14", 2],
    ["First week", "2026-12-14", 1],
  ])("%s from %s lands on week %i and loads its days once", async (name, today, target) => {
    const lesson = taskJson({ id: "88888888-8888-4888-8888-888888888888", title: "Target lesson", plannedDate: addDays(weekStartOf(target), 2) });
    const fetchMock = await renderPlan({ today, tasks: [lesson] });
    fireEvent.click(roadmap().getByRole("button", { name }));
    expect(await roadmap().findByText(`Week ${target} of 34`)).toBeDefined();
    expect(timeIn(column("Monday").getByRole("heading").parentElement!)).toBe(weekStartOf(target));
    expect(await column("Wednesday").findByText("Target lesson")).toBeDefined();
    expect(callsTo(fetchMock, "GET", weekUrl(weekStartOf(target)))).toHaveLength(1);
  });

  it("keeps the same weekday when the week changes", async () => {
    await renderPlan({ today: "2026-12-03", tasks: [] });
    expect(selectedTab().getAttribute("aria-label")).toBe("Thursday, 3 Dec");
    fireEvent.click(roadmap().getByRole("button", { name: "Next week" }));
    expect(selectedTab().getAttribute("aria-label")).toBe("Thursday, 10 Dec");
    fireEvent.click(roadmap().getByRole("button", { name: "Last week" }));
    expect(selectedTab().getAttribute("aria-label")).toBe("Thursday, 22 Jul");
  });
});

describe("PlanPage: day tabs", () => {
  it("shows seven tabs Mon to Sun in a tablist with full dates in their names", async () => {
    await renderPlan();
    const list = roadmap().getByRole("tablist");
    const tabs = within(list).getAllByRole("tab");
    expect(tabs.map((tab) => tab.textContent)).toEqual(["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]);
    expect(tabs.map((tab) => tab.getAttribute("aria-label"))).toEqual([
      "Monday, 30 Nov", "Tuesday, 1 Dec", "Wednesday, 2 Dec", "Thursday, 3 Dec", "Friday, 4 Dec", "Saturday, 5 Dec", "Sunday, 6 Dec",
    ]);
  });

  it.each([
    ["today in the week", "2026-12-03", "Thursday"],
    ["the first day", MON, "Monday"],
    ["before the plan", "2026-11-01", "Monday"],
    ["after the plan", "2027-08-10", "Monday"],
  ])("opens on the right day for %s (%s): %s", async (_label, today, weekday) => {
    await renderPlan({ today, tasks: [] });
    expect(selectedTab().getAttribute("aria-label")).toMatch(new RegExp(`^${weekday},`));
    expect(roadmap().getAllByRole("tab").filter((tab) => tab.getAttribute("aria-selected") === "true")).toHaveLength(1);
  });

  it.each([
    ["ArrowRight", MON, "Tuesday"],
    ["ArrowLeft", MON, "Sunday"],
    ["End", MON, "Sunday"],
    ["Home", "2026-12-03", "Monday"],
  ])("%s on the tablist from %s selects and focuses %s", async (key, today, weekday) => {
    await renderPlan({ today, tasks: [] });
    fireEvent.keyDown(selectedTab(), { key });
    expect(selectedTab().getAttribute("aria-label")).toMatch(new RegExp(`^${weekday},`));
    expect(document.activeElement).toBe(selectedTab());
  });

  it("only the selected tab is in the tab order", async () => {
    await renderPlan({ tasks: [] });
    expect(roadmap().getAllByRole("tab").filter((tab) => tab.getAttribute("tabindex") === "0")).toEqual([selectedTab()]);
  });
});

describe("PlanPage: day content", () => {
  it.each([
    ["Monday", "Monday, 30 Nov"],
    ["Tuesday", "Tuesday, 1 Dec"],
    ["Sunday", "Sunday, 6 Dec"],
  ])("shows %s as a large heading %s", async (weekday, label) => {
    await renderPlan();
    const heading = column(weekday).getByRole("heading", { name: label });
    expect(heading.classList.contains("t-title3")).toBe(true);
    expect(heading.querySelector("time")?.getAttribute("datetime")).toBe(addDays(MON, WEEKDAYS.indexOf(weekday)));
  });

  it("shows only the selected day's tasks as bullets and loads the week with one /tasks call", async () => {
    const fetchMock = await renderPlan();
    expect(await column("Monday").findByText("Active recall")).toBeDefined();
    expect(column("Monday").getByText("Write notes").closest("li")).not.toBeNull();
    expect(column("Monday").queryByText("Course lesson")).toBeNull();
    expect(column("Tuesday").getByText("Course lesson")).toBeDefined();
    expect(column("Tuesday").queryByText("Active recall")).toBeNull();
    expect(callsTo(fetchMock, "GET", weekUrl(MON))).toHaveLength(1);
    expect(fetchMock.mock.calls.filter(([url]) => String(url).startsWith("/api/today"))).toHaveLength(0);
  });

  it("says Nothing planned on an empty day", async () => {
    await renderPlan({ tasks: [] });
    expect(column("Wednesday").getByText("Nothing planned")).toBeDefined();
  });

  it("shows each task's detail under its title", async () => {
    await renderPlan();
    await column("Tuesday").findByText("Course lesson");
    expect(column("Tuesday").getByText("APIs")).toBeDefined();
  });

  it.each([
    ["AI course", "Padho with Pratyush · AI Engineer"],
    ["System design", "System Design Primer"],
  ])("a %s task shows its resource", async (title, resource) => {
    await renderPlan({ tasks: [taskJson({ id: "99999999-9999-4999-8999-999999999999", title, plannedDate: "2026-12-01" })] });
    await column("Tuesday").findByText(title);
    expect(column("Tuesday").getByText(resource)).toBeDefined();
  });
});

describe("PlanPage: moving tasks", () => {
  it("each task has a Move menu with Tomorrow, Next week, Pick a day and the other days of the week", async () => {
    await renderPlan();
    await column("Monday").findByText("Active recall");
    const button = screen.getByRole("button", { name: "Move Active recall" });
    expect(button.getAttribute("aria-haspopup")).toBe("menu");
    fireEvent.click(button);
    const menu = within(screen.getByRole("menu"));
    const names = menu.getAllByRole("menuitem").map((m) => m.textContent?.trim());
    expect([...names].sort()).toEqual(["Tomorrow", "Next week", "Pick a day…", ...WEEKDAYS.slice(1).map((d) => `Move to ${d}`)].sort());
  });

  it.each([
    ["Move to Wednesday", "2026-12-02", "Wednesday", "Moved to Wed 2 Dec"],
    ["Tomorrow", "2026-12-01", "Tuesday", "Moved to Tue 1 Dec"],
    ["Next week", "2026-12-07", null, "Moved to Mon 7 Dec"],
  ])("%s moves the task to %s and shows a polite toast whose Undo moves it back", async (item, date, weekday, message) => {
    const fetchMock = await renderPlan({ routes: { [`PATCH ${moveUrl(RECALL.id)}`]: (body) => json({ ...RECALL, ...(body as object) }) } });
    await column("Monday").findByText("Active recall");
    openMenu("Active recall");
    fireEvent.click(screen.getByRole("menuitem", { name: item }));
    if (weekday) expect(column(weekday).getByText("Active recall")).toBeDefined();
    expect(column("Monday").queryByText("Active recall")).toBeNull();
    const toast = await screen.findByText(message);
    const region = toast.closest('[aria-live="polite"], [role="status"]') as HTMLElement | null;
    expect(region).not.toBeNull();
    expect(callsTo(fetchMock, "PATCH", moveUrl(RECALL.id))[0]!.body).toEqual({ plannedDate: date });
    fireEvent.click(within(region!).getByRole("button", { name: "Undo" }));
    await waitFor(() => expect(callsTo(fetchMock, "PATCH", moveUrl(RECALL.id))).toHaveLength(2));
    expect(callsTo(fetchMock, "PATCH", moveUrl(RECALL.id))[1]!.body).toEqual({ plannedDate: MON });
    await waitFor(() => expect(column("Monday").getByText("Active recall")).toBeDefined());
    await waitFor(() => expect(screen.queryByText(message)).toBeNull());
  });

  it("Pick a day reveals a date input bounded to the plan and choosing a date moves the task", async () => {
    const fetchMock = await renderPlan({ routes: { [`PATCH ${moveUrl(RECALL.id)}`]: (body) => json({ ...RECALL, ...(body as object) }) } });
    await column("Monday").findByText("Active recall");
    expect(screen.queryByLabelText("Pick a day")).toBeNull();
    openMenu("Active recall");
    fireEvent.click(screen.getByRole("menuitem", { name: "Pick a day…" }));
    const input = screen.getByLabelText("Pick a day") as HTMLInputElement;
    expect(input.type).toBe("date");
    expect(input.min).toBe(MON);
    expect(input.max).toBe("2027-07-25");
    fireEvent.change(input, { target: { value: "2026-12-15" } });
    await waitFor(() => expect(callsTo(fetchMock, "PATCH", moveUrl(RECALL.id))).toHaveLength(1));
    expect(callsTo(fetchMock, "PATCH", moveUrl(RECALL.id))[0]!.body).toEqual({ plannedDate: "2026-12-15" });
    expect(column("Monday").queryByText("Active recall")).toBeNull();
    expect(await screen.findByText("Moved to Tue 15 Dec")).toBeDefined();
  });

  it("Escape closes the menu and returns focus to the Move button", async () => {
    await renderPlan();
    await column("Monday").findByText("Active recall");
    openMenu("Active recall");
    fireEvent.keyDown(screen.getByRole("menu"), { key: "Escape" });
    expect(screen.queryByRole("menu")).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Move Active recall" }));
  });

  it("choosing a day moves the task right away and calls moveTask", async () => {
    const fetchMock = await renderPlan({ routes: { [`PATCH ${moveUrl(RECALL.id)}`]: never } });
    await column("Monday").findByText("Active recall");
    openMenu("Active recall");
    fireEvent.click(screen.getByRole("menuitem", { name: "Move to Wednesday" }));
    expect(column("Wednesday").getByText("Active recall")).toBeDefined();
    expect(column("Monday").queryByText("Active recall")).toBeNull();
    await waitFor(() => expect(callsTo(fetchMock, "PATCH", moveUrl(RECALL.id))).toHaveLength(1));
    expect(callsTo(fetchMock, "PATCH", moveUrl(RECALL.id))[0]!.body).toEqual({ plannedDate: "2026-12-02" });
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("keeps the task on the new day once the server agrees and tells Today the tasks changed", async () => {
    await renderPlan({ routes: { [`PATCH ${moveUrl(RECALL.id)}`]: () => json({ ...RECALL, plannedDate: "2026-12-02", originalDate: MON }) } });
    const changed = listenForTasksChanged();
    await column("Monday").findByText("Active recall");
    openMenu("Active recall");
    fireEvent.click(screen.getByRole("menuitem", { name: "Move to Wednesday" }));
    await waitFor(() => expect(column("Wednesday").getByText("Active recall")).toBeDefined());
    expect(screen.queryByRole("alert")).toBeNull();
    await waitFor(() => expect(changed).toHaveBeenCalledTimes(1));
  });

  it.each([
    ["a full day", () => problem(409, "Day is full"), "Day is full"],
    ["a server error", () => problem(500, "Internal Server Error"), null],
  ])("on %s shows an alert, puts the task back and does not tell Today", async (_label, reply, message) => {
    await renderPlan({ routes: { [`PATCH ${moveUrl(RECALL.id)}`]: reply } });
    const changed = listenForTasksChanged();
    await column("Monday").findByText("Active recall");
    openMenu("Active recall");
    fireEvent.click(screen.getByRole("menuitem", { name: "Move to Tuesday" }));
    const alert = await screen.findByRole("alert");
    if (message) expect(alert.textContent).toContain(message);
    await waitFor(() => expect(column("Monday").getByText("Active recall")).toBeDefined());
    expect(column("Tuesday").queryByText("Active recall")).toBeNull();
    expect(changed).not.toHaveBeenCalled();
  });

  it("dragging a task onto another day column moves it", async () => {
    const fetchMock = await renderPlan({ routes: { [`PATCH ${moveUrl(RECALL.id)}`]: () => json({ ...RECALL, plannedDate: "2026-12-03", originalDate: MON }) } });
    const item = (await column("Monday").findByText("Active recall")).closest("li")!;
    expect(item.getAttribute("draggable")).toBe("true");
    const store = new Map<string, string>();
    const dataTransfer = {
      setData: (type: string, value: string) => store.set(type, value),
      getData: (type: string) => store.get(type) ?? "",
      types: [] as string[],
      effectAllowed: "all",
      dropEffect: "move",
    };
    const target = tabFor("Thursday");
    fireEvent.dragStart(item, { dataTransfer });
    fireEvent.dragOver(target, { dataTransfer });
    fireEvent.drop(target, { dataTransfer });
    fireEvent.dragEnd(item, { dataTransfer });
    await waitFor(() => expect(column("Thursday").getByText("Active recall")).toBeDefined());
    expect(callsTo(fetchMock, "PATCH", moveUrl(RECALL.id))[0]!.body).toEqual({ plannedDate: "2026-12-03" });
  });
});

describe("PlanPage: catch up", () => {
  it("Catch up missed days calls reschedule, reports the count and refreshes", async () => {
    let rescheduled = false;
    const moved = { ...RECALL, plannedDate: "2026-12-01", originalDate: MON };
    const fetchMock = stubFetch({
      "GET /api/plan": () => json(planJson()),
      ...dayRoutes((date) => byDate(rescheduled ? [moved, LESSON] : [RECALL, LESSON])(date)),
      "POST /api/plan/reschedule": () => {
        rescheduled = true;
        return json({ moved: 3 });
      },
    });
    const changed = listenForTasksChanged();
    render(<PlanPage today="2026-12-01" />);
    await screen.findByRole("navigation", { name: "Roadmap pages" });
    await column("Monday").findByText("Active recall");
    fireEvent.click(screen.getByRole("button", { name: "Catch up missed days" }));
    const report = await screen.findByText(/Moved 3 tasks/);
    expect(report.closest('[role="status"]')).not.toBeNull();
    expect(callsTo(fetchMock, "POST", "/api/plan/reschedule")).toHaveLength(1);
    await waitFor(() => expect(column("Tuesday").getByText("Active recall")).toBeDefined());
    expect(column("Monday").queryByText("Active recall")).toBeNull();
    expect(callsTo(fetchMock, "GET", "/api/plan").length).toBeGreaterThanOrEqual(2);
    expect(changed).toHaveBeenCalledTimes(1);
  });

  it("a failed catch up shows an alert, keeps the week and does not tell Today", async () => {
    await renderPlan({ routes: { "POST /api/plan/reschedule": () => problem(500, "Internal Server Error") } });
    const changed = listenForTasksChanged();
    await column("Monday").findByText("Active recall");
    fireEvent.click(screen.getByRole("button", { name: "Catch up missed days" }));
    expect(await screen.findByRole("alert")).toBeDefined();
    expect(column("Monday").getByText("Active recall")).toBeDefined();
    expect(changed).not.toHaveBeenCalled();
  });
});

