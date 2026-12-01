import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { AgentsPage } from "./AgentsPage";
import { PLAN_PROPOSAL_ID, callsTo, coachMessageJson, coachThreadJson, coachTurnJson, json, listenForTasksChanged, rescheduleProposalJson, stubFetch } from "../lib/fetch-stub.fixture";

const AGENTS = [
  ["Guitar coach", "guitar_coach"],
  ["Planner", "planner"],
  ["Skill architect", "skill_architect"],
  ["Revision coach", "revision_coach"],
  ["Insights analyst", "insights_analyst"],
  ["Career coach", "career_coach"],
] as const;

const threadRoutes = Object.fromEntries(
  AGENTS.map(([label, id]) => [`GET /api/coach/${id}`, () => json(coachThreadJson([coachMessageJson("model", `Hello from ${label}`)]))]),
);

const renderPage = async (routes: Parameters<typeof stubFetch>[0] = {}) => {
  const fetchMock = stubFetch({ ...threadRoutes, ...routes });
  render(<AgentsPage />);
  await screen.findByText("Hello from Guitar coach");
  return fetchMock;
};

const picker = () => within(screen.getByRole("radiogroup", { name: "Agent" }));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("AgentsPage", () => {
  it("offers every coach agent and starts with the guitar coach", async () => {
    const fetchMock = await renderPage();
    expect(picker().getAllByRole("radio").map((r) => r.getAttribute("aria-label") ?? r.textContent)).toEqual(AGENTS.map(([label]) => label));
    expect((picker().getByRole("radio", { name: "Guitar coach" }) as HTMLInputElement).checked).toBe(true);
    expect(callsTo(fetchMock, "GET", "/api/coach/guitar_coach")).toHaveLength(1);
  });

  it.each(AGENTS.slice(1))("choosing %s loads that agent's thread and replaces the previous one", async (label, id) => {
    const fetchMock = await renderPage();
    fireEvent.click(picker().getByRole("radio", { name: label }));
    expect(await screen.findByText(`Hello from ${label}`)).toBeDefined();
    expect(screen.queryByText("Hello from Guitar coach")).toBeNull();
    expect(callsTo(fetchMock, "GET", `/api/coach/${id}`)).toHaveLength(1);
  });

  it("sends turns to the chosen agent", async () => {
    const turnUrl = "/api/coach/career_coach/turn";
    const fetchMock = await renderPage({ [`POST ${turnUrl}`]: () => json(coachTurnJson("Which company?")) });
    fireEvent.click(picker().getByRole("radio", { name: "Career coach" }));
    await screen.findByText("Hello from Career coach");
    fireEvent.change(screen.getByLabelText("Message"), { target: { value: "Help me apply" } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    expect(await screen.findByText("Which company?")).toBeDefined();
    await waitFor(() => expect(callsTo(fetchMock, "POST", turnUrl)[0]).toMatchObject({ body: { message: "Help me apply" } }));
    expect(callsTo(fetchMock, "POST", "/api/coach/guitar_coach/turn")).toHaveLength(0);
  });

  it("approving the planner's reschedule tells Today the tasks changed", async () => {
    const approveUrl = `/api/proposals/${PLAN_PROPOSAL_ID}/approve`;
    const fetchMock = await renderPage({
      "GET /api/coach/planner": () => json(coachThreadJson([coachMessageJson("model", "Hello from Planner")], [rescheduleProposalJson()])),
      [`POST ${approveUrl}`]: () => json(rescheduleProposalJson({ status: "approved", decidedAt: "2026-11-30T05:00:00.000Z" })),
    });
    const changed = listenForTasksChanged();
    fireEvent.click(picker().getByRole("radio", { name: "Planner" }));
    fireEvent.click(await screen.findByRole("button", { name: "Approve reschedule" }));
    await waitFor(() => expect(callsTo(fetchMock, "POST", approveUrl)).toHaveLength(1));
    await waitFor(() => expect(changed).toHaveBeenCalledTimes(1));
  });
});
