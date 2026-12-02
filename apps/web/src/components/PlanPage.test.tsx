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
  await screen.findByRole("region", { name: "Week view" });
  return fetchMock;
};

const weekView = () => within(screen.getByRole("region", { name: "Week view" }));
const column = (weekday: string) => within(weekView().getByRole("region", { name: weekday }));
const timeIn = (scope: HTMLElement) => scope.querySelector("time")?.getAttribute("datetime");
const listNamed = (name: string) => within(screen.getByRole("list", { name }));
const datetimesIn = (el: HTMLElement) => [...el.querySelectorAll("time")].map((t) => t.getAttribute("datetime"));
const phaseItems = () => [...screen.getByRole("list", { name: "Phases" }).children] as HTMLElement[];
const roadmap = () => within(screen.getByRole("region", { name: "Roadmap" }));
const roadmapWeeks = () => roadmap().getAllByRole("listitem", { name: /^Week \d+$/ });
const roadmapWeek = (weekNo: number) => roadmap().getByRole("listitem", { name: `Week ${weekNo}` });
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
    expect(phaseItems()).toHaveLength(4);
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
    [1, "AI engineering", "2026-11-30", "2027-01-03", "Capstones and badge lab"],
    [2, "DSA, backend, design", "2027-01-04", "2027-03-28", "About 100 problems, 8 designs, mini API started"],
    [3, "Depth and project", "2027-03-29", "2027-05-30", "About 220 problems, 15 designs, deployed service, applications out"],
    [4, "Interview sprint", "2027-05-31", "2027-07-25", "Offers"],
  ])("phase %i %s shows its date range %s to %s", async (number, name, start, end, checkpoint) => {
    await renderPlan();
    const item = phaseItems()[number - 1]!;
    expect(within(item).getAllByText(name, { exact: false }).length).toBeGreaterThan(0);
    expect(datetimesIn(item).slice(0, 2)).toEqual([start, end]);
    const section = roadmap().getByRole("region", { name: new RegExp(`^Phase ${number}\\b`) });
    const heading = within(section).getByRole("heading", { name: `Phase ${number}: ${name}` });
    expect(heading).toBeDefined();
    expect(datetimesIn(section).slice(0, 2)).toEqual([start, end]);
    expect(within(section).getByText(`Targets ${number}`, { exact: false })).toBeDefined();
    expect(within(section).getByText(checkpoint, { exact: false })).toBeDefined();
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
    const weeks = roadmapWeeks();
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

  it.each([
    ["Monday", "Mon 30 Nov"],
    ["Tuesday", "Tue 1 Dec"],
    ["Sunday", "Sun 6 Dec"],
  ])("labels the %s column %s", async (weekday, label) => {
    await renderPlan();
    expect(weekView().getByRole("region", { name: weekday }).querySelector("time")?.textContent).toBe(label);
  });

  it("loads the selected week with one /tasks call and puts tasks in their day column", async () => {
    const fetchMock = await renderPlan();
    expect(await column("Monday").findByText("Active recall")).toBeDefined();
    expect(column("Monday").getByText("Write notes")).toBeDefined();
    expect(column("Tuesday").getByText("Course lesson")).toBeDefined();
    expect(column("Wednesday").queryByText("Active recall")).toBeNull();
    expect(callsTo(fetchMock, "GET", weekUrl(MON))).toHaveLength(1);
    expect(fetchMock.mock.calls.filter(([url]) => String(url).startsWith("/api/today"))).toHaveLength(0);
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

  it("Next week and Previous week change the week and load its days", async () => {
    const lesson2 = taskJson({ id: "88888888-8888-4888-8888-888888888888", title: "Week two lesson", plannedDate: "2026-12-09" });
    const fetchMock = await renderPlan({ tasks: [RECALL, lesson2] });
    expect(weekView().getByRole("button", { name: "Previous week" }).hasAttribute("disabled")).toBe(true);
    fireEvent.click(weekView().getByRole("button", { name: "Next week" }));
    expect(await weekView().findByRole("heading", { name: /^Week 2\b/ })).toBeDefined();
    expect(timeIn(weekView().getByRole("region", { name: "Monday" }))).toBe("2026-12-07");
    expect(await column("Wednesday").findByText("Week two lesson")).toBeDefined();
    expect(callsTo(fetchMock, "GET", weekUrl("2026-12-07"))).toHaveLength(1);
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
    const changed = listenForTasksChanged();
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

describe("PlanPage: roadmap weeks", () => {
  const topicsPlan = () => {
    const plan = planJson();
    plan.weeks[1] = { ...plan.weeks[1]!, topics: "RAG foundations, advanced RAG; capstones: Document Q&A" };
    return plan;
  };

  it.each([
    [1, 1, 5],
    [2, 6, 17],
    [3, 18, 26],
    [4, 27, 34],
  ])("phase %i lists weeks %i to %i", async (number, first, last) => {
    await renderPlan();
    const list = roadmap().getByRole("list", { name: `Phase ${number} weeks` });
    const weeks = within(list).getAllByRole("listitem", { name: /^Week \d+$/ });
    expect(weeks.map((w) => w.getAttribute("aria-label"))).toEqual(Array.from({ length: last - first + 1 }, (_, i) => `Week ${first + i}`));
    expect(list.classList.contains("weeks")).toBe(false);
    expect(list.querySelector(".week-card, .chips")).toBeNull();
    weeks.forEach((week, i) => {
      const toggle = within(week).getByRole("button", { name: new RegExp(`^Week ${first + i}\\b`) });
      expect(toggle.hasAttribute("aria-expanded")).toBe(true);
    });
  });

  it.each([
    [2, 10, 25],
    [3, 0, 25],
    [6, 25, 25],
  ])("week %i row shows %i/%i done with a progress bar", async (weekNo, done, total) => {
    const plan = planJson();
    plan.weeks[weekNo - 1] = { ...plan.weeks[weekNo - 1]!, doneTasks: done, totalTasks: total };
    await renderPlan({ routes: { "GET /api/plan": () => json(plan) } });
    const toggle = within(roadmapWeek(weekNo)).getByRole("button", { name: new RegExp(`^Week ${weekNo}\\b`) });
    expect(toggle.textContent).toContain(`${done}/${total}`);
    const bar = within(roadmapWeek(weekNo)).getByRole("progressbar");
    expect(bar.getAttribute("aria-valuenow")).toBe(String(done));
    expect(bar.getAttribute("aria-valuemax")).toBe(String(total));
  });

  it("shows every week with its start date and topics", async () => {
    await renderPlan();
    expect(roadmapWeeks()).toHaveLength(34);
    expect(datetimesIn(roadmapWeek(3))).toContain("2026-12-14");
    expect(roadmapWeek(3).querySelector('time[datetime="2026-12-14"]')?.textContent).toBe("Mon 14 Dec");
    expect(within(roadmapWeek(3)).getByText("Topics for week 3", { exact: false })).toBeDefined();
  });

  it.each([
    [3, ["Padho with Pratyush · AI Engineer", "Google Skills · Develop Agents with ADK"]],
    [10, ["Padho with Pratyush · DSA Patterns 2025", "roadmap.sh · Backend", "System Design Primer"]],
  ])("week %i lists its phase resources", async (weekNo, resources) => {
    await renderPlan();
    const week = within(roadmapWeek(weekNo));
    resources.forEach((name) => expect(week.getByText(name)).toBeDefined());
  });

  it("links a public resource in a new tab", async () => {
    await renderPlan();
    const link = within(roadmapWeek(10)).getByRole("link", { name: "System Design Primer" });
    expect(link.getAttribute("href")).toBe("https://github.com/donnemartin/system-design-primer");
    expect(link.getAttribute("rel")).toBe("noreferrer");
  });

  it.each([
    ["mixed , and ;", "RAG foundations, advanced RAG; capstones: Document Q&A", ["RAG foundations", "advanced RAG", "capstones: Document Q&A"]],
    ["middle dots", "Arrays · Hashing · Two pointers", ["Arrays", "Hashing", "Two pointers"]],
    ["commas", "Trees, Graphs, Heaps", ["Trees", "Graphs", "Heaps"]],
    ["semicolons", "Caching; Queues; Sharding", ["Caching", "Queues", "Sharding"]],
  ])("shows topics split on %s as a bulleted list", async (_label, topics, items) => {
    const plan = topicsPlan();
    plan.weeks[1] = { ...plan.weeks[1]!, topics };
    await renderPlan({ routes: { "GET /api/plan": () => json(plan) } });
    const list = within(roadmapWeek(2)).getByRole("list", { name: "Week 2 topics" });
    expect(within(list).getAllByRole("listitem").map((li) => li.textContent?.trim())).toEqual(items);
    expect(list.classList.contains("chips")).toBe(false);
  });

  it.each([
    ["week 2", "2026-12-09", 1, 2, 3],
    ["week 5", "2027-01-03", 4, 5, 6],
  ])("on %s dims past weeks, highlights this week and expands only it", async (_label, today, past, current, future) => {
    const lesson = taskJson({ id: "99999999-9999-4999-8999-999999999999", title: "This week lesson", plannedDate: today });
    await renderPlan({ today, tasks: [lesson] });
    expect(roadmapWeek(past).getAttribute("data-past")).toBe("true");
    expect(roadmapWeek(current).getAttribute("aria-current")).toBe("date");
    expect(roadmapWeek(current).getAttribute("data-past")).not.toBe("true");
    expect(roadmapWeek(future).getAttribute("data-past")).not.toBe("true");
    const toggleOf = (weekNo: number) => within(roadmapWeek(weekNo)).getByRole("button", { name: new RegExp(`^Week ${weekNo}\\b`) });
    expect(toggleOf(current).getAttribute("aria-expanded")).toBe("true");
    expect(toggleOf(past).getAttribute("aria-expanded")).toBe("false");
    expect(toggleOf(future).getAttribute("aria-expanded")).toBe("false");
    const task = await within(roadmapWeek(current)).findByText("This week lesson");
    expect(task.closest("li")).not.toBeNull();
  });

  it("expands no week when today is outside the plan", async () => {
    await renderPlan({ today: "2026-11-01" });
    expect(roadmapWeeks().filter((week) => within(week).getByRole("button", { name: /^Week \d+\b/ }).getAttribute("aria-expanded") === "true")).toEqual([]);
  });

  it("expanding a week loads its tasks once and shows days, tasks and detail", async () => {
    const lesson2 = taskJson({ id: "88888888-8888-4888-8888-888888888888", title: "Week two lesson", plannedDate: "2026-12-09", detail: "advanced RAG" });
    const fetchMock = await renderPlan({ tasks: [RECALL, lesson2] });
    const toggle = within(roadmapWeek(2)).getByRole("button", { expanded: false });
    fireEvent.click(toggle);
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    const week = within(roadmapWeek(2));
    expect((await week.findByText("Week two lesson")).closest("li")).not.toBeNull();
    expect(week.getByText("advanced RAG")).toBeDefined();
    expect(datetimesIn(roadmapWeek(2))).toEqual(expect.arrayContaining(Array.from({ length: 7 }, (_, i) => addDays("2026-12-07", i))));
    expect(callsTo(fetchMock, "GET", weekUrl("2026-12-07"))).toHaveLength(1);
    fireEvent.click(toggle);
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(within(roadmapWeek(2)).queryByText("Week two lesson")).toBeNull();
  });
});
