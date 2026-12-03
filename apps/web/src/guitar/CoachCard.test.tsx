import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { CoachCard } from "./CoachCard";
import {
  PLAN_PROPOSAL_ID,
  agentCardsProposalJson,
  applicationProposalJson,
  callsTo,
  coachMessageJson,
  coachThreadJson,
  coachTurnJson,
  json,
  listenForTasksChanged,
  planProposalJson,
  problem,
  rescheduleProposalJson,
  stubFetch,
  trackProposalJson,
} from "../lib/fetch-stub.fixture";

const THREAD_URL = "/api/coach/guitar_coach";
const TURN_URL = "/api/coach/guitar_coach/turn";
const APPROVE_URL = `/api/proposals/${PLAN_PROPOSAL_ID}/approve`;
const REJECT_URL = `/api/proposals/${PLAN_PROPOSAL_ID}/reject`;
const GREETING = "What is your level and what do you want to play?";

const renderCoach = async (routes: Parameters<typeof stubFetch>[0] = {}, thread = coachThreadJson([coachMessageJson("model", GREETING)])) => {
  const fetchMock = stubFetch({ [`GET ${THREAD_URL}`]: () => json(thread), ...routes });
  render(<CoachCard agent="guitar_coach" />);
  await screen.findByRole("list", { name: "Conversation" });
  return fetchMock;
};

const conversation = () => within(screen.getByRole("list", { name: "Conversation" }));
const button = (name: string) => screen.getByRole("button", { name });

const send = (text: string) => {
  fireEvent.change(screen.getByLabelText("Message"), { target: { value: text } });
  fireEvent.click(button("Send"));
};

const withPlan = (routes: Parameters<typeof stubFetch>[0] = {}) =>
  renderCoach({ [`POST ${TURN_URL}`]: () => json(coachTurnJson("Here is your plan.", [planProposalJson()])), ...routes });

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("CoachCard: conversation", () => {
  it("loads the rolling thread", async () => {
    const fetchMock = await renderCoach({}, coachThreadJson([coachMessageJson("user", "Hi"), coachMessageJson("model", GREETING)]));
    await conversation().findByText(GREETING);
    expect(conversation().getAllByRole("listitem").map((li) => li.textContent)).toEqual([expect.stringContaining("Hi"), expect.stringContaining(GREETING)]);
    expect(callsTo(fetchMock, "GET", THREAD_URL)).toHaveLength(1);
  });

  it("Send posts the message, shows it with the reply and clears the composer", async () => {
    const fetchMock = await renderCoach({ [`POST ${TURN_URL}`]: () => json(coachTurnJson("Great, how many minutes a day?")) });
    send("Beginner, I want to play songs");
    expect(await conversation().findByText("Great, how many minutes a day?")).toBeDefined();
    expect(conversation().getByText("Beginner, I want to play songs")).toBeDefined();
    expect(callsTo(fetchMock, "POST", TURN_URL)[0]).toMatchObject({ body: { message: "Beginner, I want to play songs" }, credentials: "include" });
    expect((screen.getByLabelText("Message") as HTMLTextAreaElement).value).toBe("");
  });

  it.each([
    ["empty", ""],
    ["whitespace only", "   "],
    ["over 4000 characters", "a".repeat(4001)],
  ])("does not send an %s message", async (_label, text) => {
    const fetchMock = await renderCoach();
    send(text);
    await waitFor(() => expect(callsTo(fetchMock, "POST", TURN_URL)).toHaveLength(0));
  });

  it.each([
    [429, "Daily AI limit reached", /daily ai limit reached/i],
    [503, "AI is not configured", /not configured/i],
    [502, "Bad Gateway", /something went wrong/i],
  ])("a %s shows a friendly alert and keeps the thread", async (status, title, message) => {
    await renderCoach({ [`POST ${TURN_URL}`]: () => problem(status, title) });
    await conversation().findByText(GREETING);
    send("Hi");
    expect((await screen.findByRole("alert")).textContent).toMatch(message);
    expect(conversation().getByText(GREETING)).toBeDefined();
    expect(screen.getByRole("button", { name: "Play Bubble pop" })).toBeDefined();
    expect(screen.getByRole("button", { name: "Try again" })).toBeDefined();
  });
});

describe("CoachCard: plan proposals", () => {
  it("shows the plan weeks and days and writes nothing until Approve plan", async () => {
    const fetchMock = await withPlan();
    send("20 minutes a day");
    const plan = within(await screen.findByRole("region", { name: "Proposed plan" }));
    expect(plan.getByText("Week 1")).toBeDefined();
    expect(plan.getByText("Week 2")).toBeDefined();
    expect(plan.getByText(/Chromatic warm-up/)).toBeDefined();
    expect(plan.getByText(/Barre chords/)).toBeDefined();
    expect(plan.getByText(/30 min/)).toBeDefined();
    expect(plan.getByRole("button", { name: "Approve plan" })).toBeDefined();
    expect(plan.getByRole("button", { name: "Dismiss" })).toBeDefined();
    expect(callsTo(fetchMock, "POST", APPROVE_URL)).toHaveLength(0);
  });

  it("a pending plan in the loaded thread is shown too", async () => {
    await renderCoach({}, coachThreadJson([coachMessageJson("model", "Here is your plan.")], [planProposalJson()]));
    expect(await screen.findByRole("button", { name: "Approve plan" })).toBeDefined();
  });

  it.each([
    ["Approve plan", APPROVE_URL, "approved", 1],
    ["Dismiss", REJECT_URL, "rejected", 0],
  ])("%s posts to %s, the plan stops offering actions and Today hears of %s changes", async (label, url, status, todayRefreshes) => {
    const fetchMock = await withPlan({ [`POST ${url}`]: () => json(planProposalJson({ status, decidedAt: "2026-11-30T05:00:00.000Z" })) });
    const changed = listenForTasksChanged();
    send("20 minutes a day");
    fireEvent.click(await screen.findByRole("button", { name: label }));
    await waitFor(() => expect(callsTo(fetchMock, "POST", url)).toHaveLength(1));
    await waitFor(() => expect(screen.queryByRole("button", { name: "Approve plan" })).toBeNull());
    expect(screen.queryByRole("button", { name: "Dismiss" })).toBeNull();
    expect(changed).toHaveBeenCalledTimes(todayRefreshes);
  });

  it("a failed approval shows an alert and keeps the actions", async () => {
    await withPlan({ [`POST ${APPROVE_URL}`]: () => problem(409, "Conflict") });
    const changed = listenForTasksChanged();
    send("20 minutes a day");
    fireEvent.click(await screen.findByRole("button", { name: "Approve plan" }));
    expect(await screen.findByRole("alert")).toBeDefined();
    expect(button("Approve plan")).toBeDefined();
    expect(changed).not.toHaveBeenCalled();
  });
});

const AGENT_PROPOSALS = [
  ["planner", "reschedule", rescheduleProposalJson, "Proposed reschedule", "Approve reschedule", ["2026-12-05", "2026-12-06"]],
  ["skill_architect", "track", trackProposalJson, "Proposed track", "Approve track", ["Rust", "skill", "Minutes", "Exercises"]],
  ["revision_coach", "cards", agentCardsProposalJson, "Proposed cards", "Approve cards", ["What is a borrow?", "Lifetimes?"]],
  ["career_coach", "application", applicationProposalJson, "Proposed application", "Approve application", ["Stripe", "Backend engineer", "Applied"]],
] as const;

const renderAgent = (agent: string, proposal: unknown, routes: Parameters<typeof stubFetch>[0] = {}) => {
  const fetchMock = stubFetch({ [`GET /api/coach/${agent}`]: () => json(coachThreadJson([], [proposal])), ...routes });
  render(<CoachCard agent={agent as never} />);
  return fetchMock;
};

describe("CoachCard: proposals from the other agents", () => {
  it.each(AGENT_PROPOSALS)("%s shows a pending %s proposal and writes nothing until approved", async (agent, _kind, proposal, region, approve, texts) => {
    const fetchMock = renderAgent(agent, proposal());
    const view = within(await screen.findByRole("region", { name: region }));
    texts.forEach((text) => expect(view.getByText(new RegExp(text))).toBeDefined());
    expect(view.getByRole("button", { name: approve })).toBeDefined();
    expect(view.getByRole("button", { name: "Dismiss" })).toBeDefined();
    expect(callsTo(fetchMock, "POST", APPROVE_URL)).toHaveLength(0);
  });

  it.each(AGENT_PROPOSALS.flatMap(([agent, kind, proposal, region, approve]) => [
    [agent, kind, approve, APPROVE_URL, "approved", region, proposal, 1],
    [agent, kind, "Dismiss", REJECT_URL, "rejected", region, proposal, 0],
  ] as const))("%s %s: %s posts to %s, marks it %s and stops offering actions", async (agent, kind, label, url, status, region, proposal, todayRefreshes) => {
    const fetchMock = renderAgent(agent, proposal(), { [`POST ${url}`]: () => json(proposal({ status, decidedAt: "2026-11-30T05:00:00.000Z" })) });
    const changed = listenForTasksChanged();
    const view = within(await screen.findByRole("region", { name: region }));
    fireEvent.click(view.getByRole("button", { name: label }));
    await waitFor(() => expect(callsTo(fetchMock, "POST", url)).toHaveLength(1));
    await waitFor(() => expect(screen.queryByRole("button", { name: `Approve ${kind}` })).toBeNull());
    expect(screen.queryByRole("button", { name: "Dismiss" })).toBeNull();
    expect(changed).toHaveBeenCalledTimes(todayRefreshes);
  });

  it("a proposal arriving in a turn is shown for that agent", async () => {
    const fetchMock = renderAgent("career_coach", applicationProposalJson({ status: "approved" }), {
      [`POST /api/coach/career_coach/turn`]: () => json(coachTurnJson("Track it?", [applicationProposalJson({ id: "24242424-2424-4424-8424-242424242424" })])),
    });
    await screen.findByRole("list", { name: "Conversation" });
    send("I applied to Stripe");
    expect(await screen.findByRole("button", { name: "Approve application" })).toBeDefined();
    expect(callsTo(fetchMock, "POST", "/api/coach/career_coach/turn")).toHaveLength(1);
  });
});
