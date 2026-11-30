import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import { AiUsageCard } from "./AiUsageCard";
import { aiUsageDaysJson, aiUsageJson, callsTo, json, problem, stubFetch } from "../lib/fetch-stub.fixture";

const URL = "/api/ai/usage?days=30";

const renderCard = async (usage: unknown = aiUsageJson()) => {
  const fetchMock = stubFetch({ [`GET ${URL}`]: () => json(usage) });
  render(<AiUsageCard />);
  await screen.findByRole("meter", { name: "Requests today" });
  return fetchMock;
};

const rowsOf = (name: string) =>
  within(screen.getByRole("table", { name }))
    .getAllByRole("row")
    .map((row) => within(row).queryAllByRole("cell").map((cell) => cell.textContent))
    .filter((cells) => cells.length > 0);

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("AiUsageCard", () => {
  it("loads 30 days of usage once", async () => {
    const fetchMock = await renderCard();
    expect(callsTo(fetchMock, "GET", URL)).toHaveLength(1);
  });

  it.each([
    ["Requests today", "3", "40"],
    ["Tokens today", "265", "200000"],
  ])("%s meter shows usage against the cap", async (name, now, max) => {
    await renderCard();
    const meter = screen.getByRole("meter", { name });
    expect(meter.getAttribute("aria-valuenow")).toBe(now);
    expect(meter.getAttribute("aria-valuemin")).toBe("0");
    expect(meter.getAttribute("aria-valuemax")).toBe(max);
  });

  it("a meter over the cap stays at the cap value with the real number in text", async () => {
    await renderCard(aiUsageJson({ today: { requests: 45, tokens: 10, limits: { requests: 40, tokens: 200000 } } }));
    const meter = screen.getByRole("meter", { name: "Requests today" });
    expect(meter.getAttribute("aria-valuenow")).toBe("40");
    expect(meter.getAttribute("aria-valuetext")).toBe("45 of 40");
  });

  it("the 30-day table lists every day oldest first", async () => {
    await renderCard();
    const rows = rowsOf("Last 30 days");
    expect(rows).toHaveLength(30);
    expect(rows[0]).toEqual(["2026-11-01", "0", "0"]);
    expect(rows.slice(-3)).toEqual([
      ["2026-11-28", "1", "120"],
      ["2026-11-29", "1", "40"],
      ["2026-11-30", "3", "265"],
    ]);
  });

  it("the per-agent table names each agent with its totals", async () => {
    await renderCard();
    expect(rowsOf("By agent")).toEqual([
      ["Guitar coach", "4", "305"],
      ["Interviewer", "1", "120"],
    ]);
  });

  it("with no runs shows zero meters and an empty-state line instead of the agent table", async () => {
    await renderCard({ today: { requests: 0, tokens: 0, limits: { requests: 40, tokens: 200000 } }, byDay: aiUsageDaysJson(), byAgent: [] });
    expect(screen.getByRole("meter", { name: "Tokens today" }).getAttribute("aria-valuenow")).toBe("0");
    expect(screen.queryByRole("table", { name: "By agent" })).toBeNull();
    expect(screen.getByText("No AI use yet.")).toBeDefined();
  });

  it("a load failure shows an alert", async () => {
    stubFetch({ [`GET ${URL}`]: () => problem(500, "Internal Server Error") });
    render(<AiUsageCard />);
    expect(await screen.findByRole("alert")).toBeDefined();
  });
});
