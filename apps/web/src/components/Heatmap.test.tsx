import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { Heatmap } from "./Heatmap";
import { activityDayJson, addDays, callsTo, json, never, problem, stubFetch, taskJson } from "../lib/fetch-stub.fixture";

const TODAY = "2026-11-30";
const FROM = addDays(TODAY, -370);
const ACTIVITY_URL = `/api/activity?from=${FROM}&to=${TODAY}`;

const days = [
  activityDayJson(FROM, 0),
  activityDayJson("2026-11-26", 60),
  activityDayJson("2026-11-27", 1),
  activityDayJson("2026-11-28", 0, { plannedMinutes: 90 }),
  activityDayJson("2026-11-29", 130),
  activityDayJson(TODAY, 45),
];

const RECALL = taskJson({ title: "Active recall", status: "done", completedAt: "2026-11-29T03:00:00.000Z", plannedDate: "2026-11-29" });
const LESSON = taskJson({ id: "55555555-5555-4555-8555-555555555555", title: "Course lesson", minutes: 100, plannedDate: "2026-11-29", status: "done", completedAt: "2026-11-29T05:00:00.000Z" });

const grid = () => within(screen.getByRole("group", { name: "Activity heatmap" }));
const cell = (date: string, minutes: number) => grid().getByRole("button", { name: `${date}: ${minutes} min` });

const renderHeatmap = async (routes: Parameters<typeof stubFetch>[0] = {}) => {
  const fetchMock = stubFetch({ [`GET ${ACTIVITY_URL}`]: () => json(days), ...routes });
  render(<Heatmap today={TODAY} />);
  await screen.findByRole("button", { name: `${TODAY}: 45 min` });
  return fetchMock;
};

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("Heatmap: grid", () => {
  it("asks for the last 371 days once and draws one button per day, oldest first", async () => {
    const fetchMock = await renderHeatmap();
    expect(callsTo(fetchMock, "GET", ACTIVITY_URL)).toHaveLength(1);
    const cells = grid().getAllByRole("button");
    expect(cells).toHaveLength(371);
    expect(cells[0]!.getAttribute("aria-label")).toBe(`${FROM}: 0 min`);
    expect(cells.at(-1)!.getAttribute("aria-label")).toBe(`${TODAY}: 45 min`);
  });

  it("has an Activity heading", async () => {
    await renderHeatmap();
    expect(screen.getByRole("heading", { name: "Activity" })).toBeDefined();
  });

  it.each([
    ["2026-11-25", 0, "0"],
    ["2026-11-27", 1, "1"],
    [TODAY, 45, "2"],
    ["2026-11-26", 60, "3"],
    ["2026-11-29", 130, "4"],
    ["2026-11-28", 0, "0"],
  ])("cell %s with %i min has intensity level %s", async (date, minutes, level) => {
    await renderHeatmap();
    expect(cell(date, minutes).getAttribute("data-level")).toBe(level);
  });

  it("labels every month in the range once per month, oldest first", async () => {
    await renderHeatmap();
    const labels = [...screen.getByRole("region", { name: "Activity" }).querySelectorAll("time")]
      .filter((t) => /^\d{4}-\d{2}$/.test(t.getAttribute("datetime") ?? ""))
      .map((t) => [t.getAttribute("datetime"), t.textContent]);
    expect(labels).toEqual([
      ["2025-11", "Nov"],
      ["2025-12", "Dec"],
      ["2026-01", "Jan"],
      ["2026-02", "Feb"],
      ["2026-03", "Mar"],
      ["2026-04", "Apr"],
      ["2026-05", "May"],
      ["2026-06", "Jun"],
      ["2026-07", "Jul"],
      ["2026-08", "Aug"],
      ["2026-09", "Sep"],
      ["2026-10", "Oct"],
      ["2026-11", "Nov"],
    ]);
  });

  it("fills days missing from the response as 0 min", async () => {
    await renderHeatmap();
    expect(cell(addDays(TODAY, -100), 0).getAttribute("data-level")).toBe("0");
  });

  it.each([
    ["a server error", () => problem(500, "Internal Server Error")],
    ["a malformed payload", () => json([{ date: "nope" }])],
  ])("shows an alert on %s", async (_label, reply) => {
    stubFetch({ [`GET ${ACTIVITY_URL}`]: reply });
    render(<Heatmap today={TODAY} />);
    expect(await screen.findByRole("alert")).toBeDefined();
  });
});

describe("Heatmap: loading", () => {
  it("the Activity card is busy while activity is pending and not after", async () => {
    stubFetch({ [`GET ${ACTIVITY_URL}`]: never });
    render(<Heatmap today={TODAY} />);
    expect(screen.getByRole("region", { name: "Activity" }).getAttribute("aria-busy")).toBe("true");
    cleanup();
    await renderHeatmap();
    expect(screen.getByRole("region", { name: "Activity" }).getAttribute("aria-busy")).not.toBe("true");
  });
});

describe("Heatmap: shared tooltip", () => {
  const tooltips = () => document.querySelectorAll('[role="tooltip"]');
  const hover = (element: HTMLElement) => {
    fireEvent.pointerEnter(element);
    fireEvent.mouseEnter(element);
  };

  it.each([
    ["hover", hover],
    ["focus", (element: HTMLElement) => fireEvent.focus(element)],
  ])("on %s one tooltip follows the cell and describes it", async (_label, enter) => {
    await renderHeatmap();
    enter(cell("2026-11-29", 130));
    const tip = screen.getByRole("tooltip");
    expect(tip.textContent).toContain("130 min");
    expect(cell("2026-11-29", 130).getAttribute("aria-describedby")).toBe(tip.id);
    enter(cell("2026-11-26", 60));
    expect(tooltips()).toHaveLength(1);
    expect(screen.getByRole("tooltip")).toBe(tip);
    expect(tip.textContent).toContain("60 min");
    expect(tip.textContent).not.toContain("130 min");
  });

  it("renders at most one tooltip element for all 371 cells", async () => {
    await renderHeatmap();
    expect(tooltips().length).toBeLessThanOrEqual(1);
    grid().getAllByRole("button").slice(-5).forEach(hover);
    expect(tooltips()).toHaveLength(1);
  });
});

describe("Heatmap: drill-down", () => {
  const details = () => within(screen.getByRole("region", { name: "Day details" }));

  it("clicking a cell loads that day and lists its tasks", async () => {
    const fetchMock = await renderHeatmap({
      "GET /api/activity/2026-11-29": () => json({ day: activityDayJson("2026-11-29", 130), tasks: [RECALL, LESSON] }),
    });
    fireEvent.click(cell("2026-11-29", 130));
    expect(await details().findByText("Active recall")).toBeDefined();
    expect(details().getByText("Course lesson")).toBeDefined();
    expect(details().getAllByRole("listitem")).toHaveLength(2);
    expect(details().getByText((_c, el) => el?.tagName === "TIME" && el.getAttribute("datetime") === "2026-11-29")).toBeDefined();
    expect(callsTo(fetchMock, "GET", "/api/activity/2026-11-29")).toHaveLength(1);
    expect(cell("2026-11-29", 130).getAttribute("aria-pressed")).toBe("true");
    expect(cell(TODAY, 45).getAttribute("aria-pressed")).toBe("false");
  });

  it("switches the panel when another cell is clicked", async () => {
    await renderHeatmap({
      "GET /api/activity/2026-11-29": () => json({ day: activityDayJson("2026-11-29", 130), tasks: [RECALL] }),
      [`GET /api/activity/${TODAY}`]: () => json({ day: activityDayJson(TODAY, 45), tasks: [LESSON] }),
    });
    fireEvent.click(cell("2026-11-29", 130));
    await details().findByText("Active recall");
    fireEvent.click(cell(TODAY, 45));
    expect(await details().findByText("Course lesson")).toBeDefined();
    expect(details().queryByText("Active recall")).toBeNull();
  });

  it("an empty day says so", async () => {
    await renderHeatmap({ [`GET /api/activity/${FROM}`]: () => json({ day: activityDayJson(FROM, 0), tasks: [] }) });
    fireEvent.click(cell(FROM, 0));
    expect(await details().findByText("No tasks on this day")).toBeDefined();
  });

  it("a failed day load shows an alert", async () => {
    await renderHeatmap({ [`GET /api/activity/${TODAY}`]: () => problem(500, "Internal Server Error") });
    fireEvent.click(cell(TODAY, 45));
    expect(await screen.findByRole("alert")).toBeDefined();
  });

  it("shows no panel before any cell is chosen", async () => {
    await renderHeatmap({ [`GET /api/activity/${TODAY}`]: never });
    expect(screen.queryByRole("region", { name: "Day details" })).toBeNull();
  });
});
