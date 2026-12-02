import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { InsightsPage, type ProgressSection } from "./InsightsPage";
import {
  addDays,
  callsTo,
  forecastJson,
  insightJson,
  insightsChartsJson,
  insightsSummaryJson,
  json,
  never,
  problem,
  streakJson,
  stubFetch,
  sundayReportJson,
} from "../lib/fetch-stub.fixture";

const MONDAY = "2026-11-30";
const SUNDAY = "2026-12-06";

const routesFor = (today: string, summary: unknown = insightsSummaryJson()) => ({
  [`GET /api/insights/summary?date=${today}`]: () => json(summary),
  [`GET /api/insights/charts?date=${today}`]: () => json(insightsChartsJson()),
  [`GET /api/activity?from=${addDays(today, -370)}&to=${today}`]: () => json([]),
});

const renderPage = async (
  today = MONDAY,
  summary: unknown = insightsSummaryJson(),
  extra: Parameters<typeof stubFetch>[0] = {},
  section: ProgressSection = "overview",
) => {
  const fetchMock = stubFetch({ ...routesFor(today, summary), ...extra });
  render(<InsightsPage today={today} section={section} />);
  if (section === "overview") await screen.findByRole("region", { name: "Forecast" });
  if (section === "activity") await screen.findByRole("region", { name: "Activity" });
  if (section === "charts") await screen.findByRole("region", { name: "Topics" });
  return fetchMock;
};

const renderCharts = (extra: Parameters<typeof stubFetch>[0] = {}) => renderPage(MONDAY, insightsSummaryJson(), extra, "charts");
const renderActivity = (today = MONDAY, extra: Parameters<typeof stubFetch>[0] = {}) => renderPage(today, insightsSummaryJson(), extra, "activity");

const region = (name: string) => within(screen.getByRole("region", { name }));

beforeEach(() => {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("InsightsPage: forecast card", () => {
  it.each<[string, Record<string, unknown>, string[], Record<string, unknown>?]>([
    ["ahead of the goal", {}, ["10 Dec 2026", "25 Jul 2027", "227 days ahead", "8 Dec 2026 – 14 Dec 2026"]],
    ["behind the goal", { finish: "2027-08-26", early: "2027-08-10", late: "2027-10-30", daysAhead: -32 }, ["26 Aug 2027", "25 Jul 2027", "32 days behind", "10 Aug 2027 – 30 Oct 2027"]],
    ["one day ahead", { finish: "2027-07-24", early: "2027-07-24", late: "2027-07-24", daysAhead: 1 }, ["24 Jul 2027", "1 day ahead"]],
    ["one day behind", { finish: "2027-07-26", early: "2027-07-26", late: "2027-07-26", daysAhead: -1 }, ["26 Jul 2027", "1 day behind"]],
    ["exactly on the goal", { finish: "2027-07-25", early: "2027-07-25", late: "2027-07-25", daysAhead: 0 }, ["On the goal date"]],
    ["no pace yet", { pace: 0, finish: null, early: null, late: null, daysAhead: null }, ["Not enough data yet", "25 Jul 2027"]],
    ["no completions at all", { pace: 0, finish: null, early: null, late: null, daysAhead: null }, ["25 Jul 2027"], { planVsActual: [] }],
  ])("%s", async (_label, overrides, texts, charts = {}) => {
    await renderPage(MONDAY, insightsSummaryJson({ forecast: forecastJson(overrides) }), {
      [`GET /api/insights/charts?date=${MONDAY}`]: () => json(insightsChartsJson(charts)),
    });
    for (const text of texts) expect(region("Forecast").getByText(text)).toBeDefined();
    expect(await region("Forecast").findByRole("img", { name: /planned.*done/i })).toBeDefined();
    const card = screen.getByRole("region", { name: "Forecast" });
    const withoutHeading = card.textContent!.replace("Forecast", "").replace(/Not enough data( yet)?/g, "").trim();
    expect(withoutHeading.length).toBeGreaterThan(0);
  });

  it("asks for the summary for today once", async () => {
    const fetchMock = await renderPage();
    expect(callsTo(fetchMock, "GET", `/api/insights/summary?date=${MONDAY}`)).toHaveLength(1);
  });

  it("shows an alert when the summary fails", async () => {
    stubFetch({ ...routesFor(MONDAY), [`GET /api/insights/summary?date=${MONDAY}`]: () => problem(500, "Internal Server Error") });
    render(<InsightsPage today={MONDAY} section="overview" />);
    expect(await screen.findByRole("alert")).toBeDefined();
  });
});

describe("InsightsPage: streak card", () => {
  const AT_RISK = "Log 30 minutes today to keep it going";

  it.each<[string, Record<string, unknown>, string[], string, boolean]>([
    ["safe 4-day streak with 2 freezes", { current: 4, longest: 9, freezes: 2, atRisk: false }, ["4 days", "Longest 9 days"], "2 freezes", false],
    ["1-day streak at risk", { current: 1, longest: 1, freezes: 1, atRisk: true }, ["1 day", "Longest 1 day"], "1 freeze", true],
    ["no streak to lose", { current: 0, longest: 5, freezes: 0, atRisk: true }, ["0 days", "Longest 5 days"], "0 freezes", false],
    ["brand new with no data", { current: 0, longest: 0, freezes: 0, atRisk: false, states: [] }, [], "0 freezes", false],
  ])("%s", async (_label, overrides, texts, freezes, atRisk) => {
    const streak = streakJson(overrides);
    await renderPage(MONDAY, insightsSummaryJson({ streak }));
    const card = region("Streak");
    for (const text of texts) expect(card.getByText(text)).toBeDefined();
    expect(card.getByRole("img", { name: freezes })).toBeDefined();
    expect(card.queryByText(AT_RISK) !== null).toBe(atRisk);
    expect(within(card.getByRole("list", { name: "Last 30 days" })).getAllByRole("listitem")).toHaveLength(30);
    expect(card.getByRole("img", { name: new RegExp(`current ${streak.current}\\b.*best ${streak.longest}\\b`, "i") })).toBeDefined();
  });
});

describe("InsightsPage: auto insights", () => {
  const list = () => within(screen.getByRole("list", { name: "Auto insights" }));

  it.each<[string, Record<string, unknown>, "info" | "warn", string]>([
    ["behind_goal", { daysBehind: 12 }, "warn", "You are 12 days behind the 25 Jul 2027 goal."],
    ["streak_at_risk", { current: 5 }, "warn", "Your 5-day streak ends tonight unless you log 30 minutes."],
    ["low_recall_topic", { topic: "Graphs", recall: 0.5 }, "warn", "Recall on Graphs is 50%. Review it this week."],
    ["best_window", { startHour: 6, endHour: 8 }, "info", "You get the most done between 06:00 and 08:00."],
    ["bpm_flat", { exercise: "Spider walk" }, "info", "Spider walk has not got faster in 14 days."],
    ["cards_overdue", { overdue: 14 }, "warn", "14 revision cards are overdue."],
  ])("%s reads in plain English", async (type, data, severity, text) => {
    await renderPage(MONDAY, insightsSummaryJson({ insights: [insightJson(type, data, severity)] }));
    const item = list().getByText(text).closest("li");
    expect(item).not.toBeNull();
    expect(item!.getAttribute("data-severity")).toBe(severity);
    expect(list().getAllByRole("listitem")).toHaveLength(1);
  });

  it("lists every insight in order", async () => {
    await renderPage(MONDAY, insightsSummaryJson({ insights: [insightJson("cards_overdue", { overdue: 11 }), insightJson("best_window", { startHour: 20, endHour: 22 }, "info")] }));
    expect(list().getAllByRole("listitem").map((li) => li.textContent)).toEqual(["11 revision cards are overdue.", "You get the most done between 20:00 and 22:00."]);
  });

  it("says when nothing needs attention", async () => {
    await renderPage(MONDAY, insightsSummaryJson({ insights: [] }));
    expect(screen.getByText("Nothing needs attention right now.")).toBeDefined();
  });
});

describe("InsightsPage: sections", () => {
  it("activity shows the heatmap", async () => {
    await renderActivity();
    expect(await screen.findByRole("heading", { name: "Activity" })).toBeDefined();
    expect(await screen.findByRole("group", { name: "Activity heatmap" })).toBeDefined();
  });

  it("charts loads the charts for today", async () => {
    const fetchMock = await renderCharts();
    expect(await screen.findByRole("heading", { name: "Am I doing what I planned each week?" })).toBeDefined();
    expect(callsTo(fetchMock, "GET", `/api/insights/charts?date=${MONDAY}`)).toHaveLength(1);
  });

  it("does not render the Career board", async () => {
    const fetchMock = await renderCharts();
    await screen.findByRole("heading", { name: "Am I doing what I planned each week?" });
    expect(screen.queryByRole("region", { name: "Career" })).toBeNull();
    expect(screen.queryByRole("form", { name: "Add application" })).toBeNull();
    expect(callsTo(fetchMock, "GET", "/api/career/applications")).toHaveLength(0);
  });

  it("charts shows the topic constellation", async () => {
    await renderCharts();
    expect(await screen.findByRole("img", { name: "Topic constellation" })).toBeDefined();
  });

  it.each<[ProgressSection, string[], string[], string[]]>([
    ["overview", ["Forecast", "Streak", "What needs attention"], ["Activity", "Sunday report", "Topics"], ["/api/insights/summary", "/api/insights/charts"]],
    ["activity", ["Activity"], ["Forecast", "Streak", "Topics"], ["/api/activity"]],
    ["charts", ["Topics"], ["Forecast", "Streak", "Activity"], ["/api/insights/summary", "/api/insights/charts"]],
  ])("%s renders only its own cards and requests", async (section, shown, hidden, fetched) => {
    const fetchMock = await renderPage(SUNDAY, insightsSummaryJson(), { [`GET /api/insights/report?week=${SUNDAY}`]: () => json(sundayReportJson()) }, section);
    for (const name of shown) expect(screen.getByRole("region", { name })).toBeDefined();
    for (const name of hidden) expect(screen.queryByRole("region", { name })).toBeNull();
    const everyUrl = ["/api/insights/summary", "/api/insights/charts", "/api/activity", "/api/insights/report"];
    for (const url of everyUrl) {
      const calls = fetchMock.mock.calls.filter(([input]) => String(input).includes(url));
      expect(calls.length > 0).toBe(fetched.includes(url) || (section === "activity" && url === "/api/insights/report"));
    }
  });
});

describe("InsightsPage: bento layout", () => {
  it.each([
    "Am I doing what I planned each week?",
    "Are my mock scores improving?",
    "Where am I strong or weak in mocks?",
    "When in the day do I get work done?",
    "Which topics am I remembering?",
  ])("the chart %s is its own half-width card", async (question) => {
    await renderCharts();
    const card = (await screen.findByRole("heading", { name: question })).closest(".card");
    expect(card).not.toBeNull();
    expect(card!.classList.contains("span-6")).toBe(true);
    expect(within(card as HTMLElement).getAllByRole("heading", { level: 3 })).toHaveLength(1);
  });

  it.each<[string, ProgressSection]>([
    ["Forecast", "overview"],
    ["Activity", "activity"],
  ])("%s stays full width", async (name, section) => {
    await renderPage(MONDAY, insightsSummaryJson(), {}, section);
    const card = await screen.findByRole("region", { name });
    expect([...card.classList].filter((name) => name.startsWith("span-"))).toEqual([]);
  });
});

describe("InsightsPage: skeletons", () => {
  const busyCards = () => [...document.querySelectorAll('.card[aria-busy="true"]')];

  it.each<[string, string, ProgressSection]>([
    ["the summary", `GET /api/insights/summary?date=${MONDAY}`, "overview"],
    ["the charts", `GET /api/insights/charts?date=${MONDAY}`, "charts"],
  ])("shows a busy card while %s is pending", async (_label, route, section) => {
    stubFetch({ ...routesFor(MONDAY), [route]: never });
    render(<InsightsPage today={MONDAY} section={section} />);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(busyCards().length).toBeGreaterThan(0);
  });

  it.each<[ProgressSection, string]>([
    ["overview", "What needs attention"],
    ["activity", "Activity"],
    ["charts", "Topics"],
  ])("leaves no busy card in %s once loaded", async (section, anchor) => {
    await renderPage(MONDAY, insightsSummaryJson(), {}, section);
    await screen.findByRole("region", { name: anchor });
    if (section === "charts") await screen.findByRole("heading", { name: "Which topics am I remembering?" });
    if (section === "activity") await screen.findByRole("group", { name: "Activity heatmap" });
    expect(busyCards()).toEqual([]);
  });
});

describe("InsightsPage: Sunday report", () => {
  const numbers = ["23 Nov – 29 Nov", "105 of 120 min", "Streak 4 days", "6 cards reviewed", "Recall 83%", "1 mock", "Best 90 bpm"];

  it("on a Monday the report is hidden until Last week is pressed", async () => {
    const fetchMock = await renderActivity(MONDAY, {
      "GET /api/insights/report?week=2026-11-29": () => json(sundayReportJson()),
    });
    expect(screen.queryByRole("region", { name: "Sunday report" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Last week" }));
    const card = within(await screen.findByRole("region", { name: "Sunday report" }));
    for (const text of numbers) expect(card.getByText(text)).toBeDefined();
    expect(callsTo(fetchMock, "GET", "/api/insights/report?week=2026-11-29")).toHaveLength(1);
  });

  it("on a Sunday the report for this week shows by itself", async () => {
    const fetchMock = await renderActivity(SUNDAY, {
      [`GET /api/insights/report?week=${SUNDAY}`]: () => json(sundayReportJson({ week: { start: "2026-11-30", end: SUNDAY } })),
    });
    const card = within(await screen.findByRole("region", { name: "Sunday report" }));
    expect(card.getByText("30 Nov – 6 Dec")).toBeDefined();
    expect(callsTo(fetchMock, "GET", `/api/insights/report?week=${SUNDAY}`)).toHaveLength(1);
  });

  it.each<[string, Record<string, unknown>, string[]]>([
    ["plural mocks", { mocks: 2 }, ["2 mocks"]],
    ["no reviews and no clean tempo", { recall: null, bestBpm: null, cardsReviewed: 0 }, ["Recall —", "Best — bpm", "0 cards reviewed"]],
  ])("report wording: %s", async (_label, overrides, texts) => {
    await renderActivity(MONDAY, {
      "GET /api/insights/report?week=2026-11-29": () => json(sundayReportJson(overrides)),
    });
    fireEvent.click(screen.getByRole("button", { name: "Last week" }));
    const card = within(await screen.findByRole("region", { name: "Sunday report" }));
    for (const text of texts) expect(card.getByText(text)).toBeDefined();
  });

  it("a failed report shows an alert", async () => {
    await renderActivity(MONDAY, {
      "GET /api/insights/report?week=2026-11-29": () => problem(500, "Internal Server Error"),
    });
    fireEvent.click(screen.getByRole("button", { name: "Last week" }));
    expect(await screen.findByRole("alert")).toBeDefined();
  });
});
