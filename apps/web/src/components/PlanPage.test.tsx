import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { PlanPage } from "./PlanPage";
import { addDays, callsTo, json, never, planJson, problem, stubFetch, taskJson, todayJson, type TaskJson } from "../lib/fetch-stub.fixture";

const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const MON = "2026-11-30";

const RECALL = taskJson({ id: "44444444-4444-4444-8444-444444444444", title: "Active recall", minutes: 10, plannedDate: MON });
const NOTES = taskJson({ id: "66666666-6666-4666-8666-666666666666", title: "Write notes", minutes: 15, plannedDate: MON, position: 1 });
const LESSON = taskJson({ id: "55555555-5555-4555-8555-555555555555", title: "Course lesson", minutes: 75, plannedDate: "2026-12-01" });

type Routes = Parameters<typeof stubFetch>[0];

const dayRoutes = (tasksOn: (date: string) => TaskJson[]): Routes =>
  Object.fromEntries(
    Array.from({ length: 34 * 7 }, (_, i) => addDays(MON, i)).map((date) => [`GET /api/today?date=${date}`, () => json(todayJson(tasksOn(date), date))]),
  );

const byDate = (tasks: TaskJson[]) => (date: string) => tasks.filter((t) => t.plannedDate === date);

const renderPlan = async ({ today = MON, tasks = [RECALL, NOTES, LESSON], routes = {} }: { today?: string; tasks?: TaskJson[]; routes?: Routes } = {}) => {
  const fetchMock = stubFetch({ "GET /api/plan": () => json(planJson()), ...dayRoutes(byDate(tasks)), ...routes });
  render(<PlanPage today={today} />);
  await screen.findByRole("region", { name: "Week view" });
  return fetchMock;
};

const weekView = () => within(screen.getByRole("region", { name: "Week view" }));
const column = (weekday: string) => within(weekView().getByRole("region", { name: weekday }));
const timeIn = (scope: HTMLElement) => scope.querySelector("time")?.getAttribute("datetime");
const listNamed = (name: string) => within(screen.getByRole("list", { name }));
const datetimesIn = (el: HTMLElement) => [...el.querySelectorAll("time")].map((t) => t.getAttribute("datetime"));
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
    expect(screen.queryByRole("region", { name: "Week view" })).toBeNull();
    fireEvent.click(load);
    expect(await screen.findByRole("region", { name: "Week view" })).toBeDefined();
    expect(callsTo(fetchMock, "POST", "/api/plan/seed")).toHaveLength(1);
    expect(listNamed("Phases").getAllByRole("listitem")).toHaveLength(4);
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
    expect(screen.queryByRole("region", { name: "Week view" })).toBeNull();
  });
});

describe("PlanPage: roadmap overview", () => {
  it.each([
    [1, "AI engineering", "2026-11-30", "2027-01-03"],
    [2, "DSA, backend, design", "2027-01-04", "2027-03-28"],
    [3, "Depth and project", "2027-03-29", "2027-05-30"],
    [4, "Interview sprint", "2027-05-31", "2027-07-25"],
  ])("phase %i %s shows its date range %s to %s", async (number, name, start, end) => {
    await renderPlan();
    const item = listNamed("Phases").getAllByRole("listitem")[number - 1]!;
    expect(within(item).getByText(name, { exact: false })).toBeDefined();
    expect(datetimesIn(item)).toEqual([start, end]);
  });

  it.each([
    ["2027-01-03", "Capstones and badge lab"],
    ["2027-03-28", "About 100 problems, 8 designs, mini API started"],
    ["2027-05-30", "About 220 problems, 15 designs, deployed service, applications out"],
    ["2027-07-25", "Offers"],
  ])("checkpoint on %s: %s", async (date, title) => {
    await renderPlan();
    const items = listNamed("Checkpoints").getAllByRole("listitem");
    expect(items).toHaveLength(4);
    const item = items.find((li) => within(li).queryByText(title));
    expect(item).toBeDefined();
    expect(datetimesIn(item!)).toEqual([date]);
  });

  it.each([
    ["the first day", MON, 1, 1],
    ["a Wednesday in week 2", "2026-12-09", 2, 2],
    ["a Sunday ending week 5", "2027-01-03", 5, 5],
    ["the last day", "2027-07-25", 34, 34],
    ["before the plan starts", "2026-11-01", 1, null],
    ["after the plan ends", "2027-08-10", 34, null],
  ])("on %s (%s) selects week %i and highlights week %s", async (_label, today, selected, current) => {
    await renderPlan({ today });
    expect(weekView().getByRole("heading", { name: new RegExp(`^Week ${selected}\\b`) })).toBeDefined();
    const weeks = listNamed("Weeks").getAllByRole("listitem");
    expect(weeks).toHaveLength(34);
    const highlighted = weeks.filter((li) => li.getAttribute("aria-current") === "date" || li.querySelector('[aria-current="date"]'));
    expect(highlighted).toHaveLength(current === null ? 0 : 1);
    if (current !== null) expect(highlighted[0]!.textContent).toContain(`Week ${current}`);
  });
});

describe("PlanPage: week view", () => {
  it("shows seven day columns Monday to Sunday with their dates", async () => {
    await renderPlan();
    WEEKDAYS.forEach((weekday, i) => expect(timeIn(weekView().getByRole("region", { name: weekday }))).toBe(addDays(MON, i)));
  });

  it("loads each day of the selected week and puts tasks in their day column", async () => {
    const fetchMock = await renderPlan();
    expect(await column("Monday").findByText("Active recall")).toBeDefined();
    expect(column("Monday").getByText("Write notes")).toBeDefined();
    expect(column("Tuesday").getByText("Course lesson")).toBeDefined();
    expect(column("Wednesday").queryByText("Active recall")).toBeNull();
    for (let i = 0; i < 7; i += 1) expect(callsTo(fetchMock, "GET", `/api/today?date=${addDays(MON, i)}`).length).toBeGreaterThan(0);
  });

  it("Next week and Previous week change the week and load its days", async () => {
    const lesson2 = taskJson({ id: "88888888-8888-4888-8888-888888888888", title: "Week two lesson", plannedDate: "2026-12-09" });
    const fetchMock = await renderPlan({ tasks: [RECALL, lesson2] });
    expect(weekView().getByRole("button", { name: "Previous week" }).hasAttribute("disabled")).toBe(true);
    fireEvent.click(weekView().getByRole("button", { name: "Next week" }));
    expect(await weekView().findByRole("heading", { name: /^Week 2\b/ })).toBeDefined();
    expect(timeIn(weekView().getByRole("region", { name: "Monday" }))).toBe("2026-12-07");
    expect(await column("Wednesday").findByText("Week two lesson")).toBeDefined();
    expect(callsTo(fetchMock, "GET", "/api/today?date=2026-12-13").length).toBeGreaterThan(0);
    fireEvent.click(weekView().getByRole("button", { name: "Previous week" }));
    expect(await weekView().findByRole("heading", { name: /^Week 1\b/ })).toBeDefined();
    expect(await column("Monday").findByText("Active recall")).toBeDefined();
  });

  it("Next week is disabled on the last week", async () => {
    await renderPlan({ today: "2027-07-25", tasks: [] });
    expect(weekView().getByRole("button", { name: "Next week" }).hasAttribute("disabled")).toBe(true);
    expect(weekView().getByRole("button", { name: "Previous week" }).hasAttribute("disabled")).toBe(false);
  });
});

describe("PlanPage: moving tasks", () => {
  it("each task has a Move menu listing the other days of the week", async () => {
    await renderPlan();
    await column("Monday").findByText("Active recall");
    const button = screen.getByRole("button", { name: "Move Active recall" });
    expect(button.getAttribute("aria-haspopup")).toBe("menu");
    fireEvent.click(button);
    const menu = within(screen.getByRole("menu"));
    expect(menu.getAllByRole("menuitem").map((m) => m.textContent?.trim())).toEqual(WEEKDAYS.slice(1).map((d) => `Move to ${d}`));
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

  it("keeps the task on the new day once the server agrees", async () => {
    await renderPlan({ routes: { [`PATCH ${moveUrl(RECALL.id)}`]: () => json({ ...RECALL, plannedDate: "2026-12-02", originalDate: MON }) } });
    await column("Monday").findByText("Active recall");
    openMenu("Active recall");
    fireEvent.click(screen.getByRole("menuitem", { name: "Move to Wednesday" }));
    await waitFor(() => expect(column("Wednesday").getByText("Active recall")).toBeDefined());
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it.each([
    ["a full day", () => problem(409, "Day is full"), "Day is full"],
    ["a server error", () => problem(500, "Internal Server Error"), null],
  ])("on %s shows an alert and puts the task back", async (_label, reply, message) => {
    await renderPlan({ routes: { [`PATCH ${moveUrl(RECALL.id)}`]: reply } });
    await column("Monday").findByText("Active recall");
    openMenu("Active recall");
    fireEvent.click(screen.getByRole("menuitem", { name: "Move to Tuesday" }));
    const alert = await screen.findByRole("alert");
    if (message) expect(alert.textContent).toContain(message);
    await waitFor(() => expect(column("Monday").getByText("Active recall")).toBeDefined());
    expect(column("Tuesday").queryByText("Active recall")).toBeNull();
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
    const target = weekView().getByRole("region", { name: "Thursday" });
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
    render(<PlanPage today="2026-12-01" />);
    await screen.findByRole("region", { name: "Week view" });
    await column("Monday").findByText("Active recall");
    fireEvent.click(screen.getByRole("button", { name: "Catch up missed days" }));
    const report = await screen.findByText(/Moved 3 tasks/);
    expect(report.closest('[role="status"]')).not.toBeNull();
    expect(callsTo(fetchMock, "POST", "/api/plan/reschedule")).toHaveLength(1);
    await waitFor(() => expect(column("Tuesday").getByText("Active recall")).toBeDefined());
    expect(column("Monday").queryByText("Active recall")).toBeNull();
    expect(callsTo(fetchMock, "GET", "/api/plan").length).toBeGreaterThanOrEqual(2);
  });

  it("a failed catch up shows an alert and keeps the week", async () => {
    await renderPlan({ routes: { "POST /api/plan/reschedule": () => problem(500, "Internal Server Error") } });
    await column("Monday").findByText("Active recall");
    fireEvent.click(screen.getByRole("button", { name: "Catch up missed days" }));
    expect(await screen.findByRole("alert")).toBeDefined();
    expect(column("Monday").getByText("Active recall")).toBeDefined();
  });
});
