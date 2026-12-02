import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { TopicsPath } from "./TopicsPath";
import { addDays, callsTo, json, planJson, problem, stubFetch } from "../lib/fetch-stub.fixture";

const MON = "2026-11-30";

type Routes = Parameters<typeof stubFetch>[0];

const renderPath = async (today = MON, routes: Routes = {}) => {
  const fetchMock = stubFetch({ "GET /api/plan": () => json(planJson()), ...routes });
  render(<TopicsPath today={today} />);
  await screen.findByRole("list", { name: "Topics path" });
  return fetchMock;
};

const path = () => screen.getByRole("list", { name: "Topics path" });
const nodes = () => within(path()).getAllByRole("listitem", { name: /^Week \d+$/ });
const node = (weekNo: number) => within(path()).getByRole("listitem", { name: `Week ${weekNo}` });

const KEY = "pgt-topics-done";
const multiTopicPlan = () => {
  const plan = planJson();
  plan.weeks[0]!.topics = "Alpha; Beta; Gamma; Delta";
  return plan;
};
const renderMulti = async () => renderPath(MON, { "GET /api/plan": () => json(multiTopicPlan()) });
const topic = (name: string) => within(node(1)).getByRole("checkbox", { name });

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.unstubAllGlobals();
});

describe("TopicsPath", () => {
  it("loads the plan once and lists all 34 weeks in order as an ordered path", async () => {
    const fetchMock = await renderPath();
    expect(callsTo(fetchMock, "GET", "/api/plan")).toHaveLength(1);
    expect(path().tagName.toLowerCase()).toBe("ol");
    expect(nodes().map((n) => n.getAttribute("aria-label"))).toEqual(Array.from({ length: 34 }, (_, i) => `Week ${i + 1}`));
    expect(fetchMock.mock.calls.filter(([url]) => String(url).startsWith("/api/tasks"))).toHaveLength(0);
  });

  it.each([
    [1, "Topics for week 1", ["Padho with Pratyush · AI Engineer", "Google Skills · Develop Agents with ADK"]],
    [10, "Topics for week 10", ["Padho with Pratyush · DSA Patterns 2025", "roadmap.sh · Backend", "System Design Primer"]],
    [34, "Topics for week 34", ["Padho with Pratyush · DSA Patterns 2025", "System Design Primer"]],
  ])("week %i shows its number, topics and phase resources", async (weekNo, topics, resources) => {
    await renderPath();
    const week = within(node(weekNo));
    expect(week.getByText(`Week ${weekNo}`)).toBeDefined();
    expect(week.getByText(topics, { exact: false })).toBeDefined();
    resources.forEach((name) => expect(week.getByText(name)).toBeDefined());
  });

  it.each([
    ["the first day", MON, null, 1, 2],
    ["a Wednesday in week 2", "2026-12-09", 1, 2, 3],
    ["a Sunday ending week 5", "2027-01-03", 4, 5, 6],
  ])("on %s marks past weeks done and the current week as the step", async (_label, today, past, current, future) => {
    await renderPath(today);
    const steps = nodes().filter((n) => n.getAttribute("aria-current") === "step");
    expect(steps).toEqual([node(current)]);
    if (past !== null) expect(node(past).getAttribute("data-done")).toBe("true");
    expect(node(current).getAttribute("data-done")).not.toBe("true");
    expect(node(future).getAttribute("data-done")).not.toBe("true");
  });

  it("after the plan ends every week is done and none is current", async () => {
    await renderPath(addDays("2027-07-25", 10));
    expect(nodes().every((n) => n.getAttribute("data-done") === "true")).toBe(true);
    expect(nodes().filter((n) => n.getAttribute("aria-current") === "step")).toHaveLength(0);
  });

  it("has no week board", async () => {
    await renderPath();
    expect(screen.queryByRole("region", { name: "Week view" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Catch up missed days" })).toBeNull();
  });

  it("offers to load the roadmap when there is no plan, then seeds and shows the path", async () => {
    let seeded = false;
    const fetchMock = stubFetch({
      "GET /api/plan": () => (seeded ? json(planJson()) : problem(404, "Not Found")),
      "POST /api/plan/seed": () => {
        seeded = true;
        return json(planJson(), 201);
      },
    });
    render(<TopicsPath today={MON} />);
    const load = await screen.findByRole("button", { name: "Load my 34-week roadmap" });
    expect(screen.queryByRole("list", { name: "Topics path" })).toBeNull();
    fireEvent.click(load);
    expect(await screen.findByRole("list", { name: "Topics path" })).toBeDefined();
    expect(callsTo(fetchMock, "POST", "/api/plan/seed")).toHaveLength(1);
    expect(nodes()).toHaveLength(34);
    expect(screen.queryByRole("button", { name: "Load my 34-week roadmap" })).toBeNull();
  });

  it.each([
    ["the plan fails to load", { "GET /api/plan": () => problem(500, "Internal Server Error") }, false],
    ["seeding fails", { "GET /api/plan": () => problem(404, "Not Found"), "POST /api/plan/seed": () => problem(500, "Internal Server Error") }, true],
  ])("shows an alert when %s", async (_label, routes, clickLoad) => {
    stubFetch(routes);
    render(<TopicsPath today={MON} />);
    if (clickLoad) fireEvent.click(await screen.findByRole("button", { name: "Load my 34-week roadmap" }));
    expect(await screen.findByRole("alert")).toBeDefined();
    expect(screen.queryByRole("list", { name: "Topics path" })).toBeNull();
  });

  describe("coverage checklist", () => {
    it("lists each topic as an unchecked checkbox with an x / y counter", async () => {
      await renderMulti();
      ["Alpha", "Beta", "Gamma", "Delta"].forEach((name) => expect((topic(name) as HTMLInputElement).checked).toBe(false));
      expect(within(node(1)).getByText("0 / 4 covered")).toBeDefined();
    });

    it("toggling a topic marks it covered, updates the counter and persists it", async () => {
      await renderMulti();
      fireEvent.click(topic("Beta"));
      expect((topic("Beta") as HTMLInputElement).checked).toBe(true);
      expect(within(node(1)).getByText("1 / 4 covered")).toBeDefined();
      expect(JSON.parse(localStorage.getItem(KEY) ?? "[]")).toEqual(["1:Beta"]);
      fireEvent.click(topic("Beta"));
      expect(within(node(1)).getByText("0 / 4 covered")).toBeDefined();
      expect(JSON.parse(localStorage.getItem(KEY) ?? "[]")).toEqual([]);
    });

    it.each([
      ["saved coverage", JSON.stringify(["1:Gamma"]), true],
      ["bad JSON", "{not json", false],
      ["a non-array value", JSON.stringify({ a: 1 }), false],
    ])("restores %s defensively", async (_label, stored, gammaChecked) => {
      localStorage.setItem(KEY, stored);
      await renderMulti();
      expect((topic("Gamma") as HTMLInputElement).checked).toBe(gammaChecked);
    });
  });
});
