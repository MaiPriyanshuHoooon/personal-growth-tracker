import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import { Charts } from "./Charts";
import { insightsChartsJson, revisionHealthJson } from "../lib/fetch-stub.fixture";

const QUESTIONS = [
  "Am I doing what I planned each week?",
  "Are my mock scores improving?",
  "Where am I strong or weak in mocks?",
  "When in the day do I get work done?",
  "Which topics am I remembering?",
];

const renderCharts = (overrides: Record<string, unknown> = {}) =>
  render(<Charts charts={insightsChartsJson(overrides) as never} revision={revisionHealthJson() as never} />);

const sectionFor = (question: string) => {
  const section = screen.getByRole("heading", { name: question }).closest("section");
  expect(section).not.toBeNull();
  return section!;
};

const dataRows = (section: HTMLElement) => {
  const details = section.querySelector("details");
  expect(details).not.toBeNull();
  const table = within(details!).getByRole("table");
  return within(table)
    .getAllByRole("row")
    .map((row) => within(row).queryAllByRole("cell").map((cell) => cell.textContent))
    .filter((cells) => cells.length > 0);
};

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

describe("Charts", () => {
  it("has one titled section per question", () => {
    renderCharts();
    expect(screen.getAllByRole("heading").map((h) => h.textContent)).toEqual(QUESTIONS);
  });

  it.each(QUESTIONS)("%s has a closed Show data table", (question) => {
    renderCharts();
    const details = sectionFor(question).querySelector("details")!;
    expect(details.open).toBe(false);
    expect(details.querySelector("summary")?.textContent).toBe("Show data");
  });

  it.each<[string, string[][]]>([
    [QUESTIONS[0]!, [["Week 1", "600", "450"], ["Week 2", "540", "0"]]],
    [QUESTIONS[1]!, [["27 Nov 2026", "3.4"], ["30 Nov 2026", "4.2"]]],
    [QUESTIONS[2]!, [["Correctness", "4.0"], ["Problem solving", "3.0"], ["Communication", "5.0"], ["Depth", "2.0"], ["Hint handling", "3.5"]]],
    [QUESTIONS[4]!, [["Graphs", "50%", "6"], ["Heaps", "100%", "3"]]],
  ])("%s table lists the values", (question, rows) => {
    renderCharts();
    expect(dataRows(sectionFor(question))).toEqual(rows);
  });

  it("time of day table has all 12 two-hour windows", () => {
    renderCharts();
    const rows = dataRows(sectionFor(QUESTIONS[3]!));
    expect(rows).toHaveLength(12);
    expect(rows[0]).toEqual(["00:00–02:00", "0"]);
    expect(rows).toContainEqual(["06:00–08:00", "75"]);
    expect(rows).toContainEqual(["20:00–22:00", "20"]);
    expect(rows[11]).toEqual(["22:00–24:00", "0"]);
  });

  it.each<[string, Record<string, unknown>]>([
    [QUESTIONS[0]!, { planVsActual: [] }],
    [QUESTIONS[1]!, { mockTrend: [] }],
    [QUESTIONS[2]!, { skillRadar: [] }],
  ])("%s says No data yet when empty", (question, overrides) => {
    renderCharts(overrides);
    expect(within(sectionFor(question)).getByText("No data yet")).toBeDefined();
  });
});
