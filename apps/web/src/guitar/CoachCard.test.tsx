import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { CoachCard } from "./CoachCard";
import {
  PLAN_PROPOSAL_ID,
  callsTo,
  coachMessageJson,
  coachThreadJson,
  coachTurnJson,
  json,
  planProposalJson,
  problem,
  stubFetch,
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
  ])("a %s shows a friendly alert and keeps the thread", async (status, title, message) => {
    await renderCoach({ [`POST ${TURN_URL}`]: () => problem(status, title) });
    await conversation().findByText(GREETING);
    send("Hi");
    expect((await screen.findByRole("alert")).textContent).toMatch(message);
    expect(conversation().getByText(GREETING)).toBeDefined();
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
    ["Approve plan", APPROVE_URL, "approved"],
    ["Dismiss", REJECT_URL, "rejected"],
  ])("%s posts to %s and the plan stops offering actions", async (label, url, status) => {
    const fetchMock = await withPlan({ [`POST ${url}`]: () => json(planProposalJson({ status, decidedAt: "2026-11-30T05:00:00.000Z" })) });
    send("20 minutes a day");
    fireEvent.click(await screen.findByRole("button", { name: label }));
    await waitFor(() => expect(callsTo(fetchMock, "POST", url)).toHaveLength(1));
    await waitFor(() => expect(screen.queryByRole("button", { name: "Approve plan" })).toBeNull());
    expect(screen.queryByRole("button", { name: "Dismiss" })).toBeNull();
  });

  it("a failed approval shows an alert and keeps the actions", async () => {
    await withPlan({ [`POST ${APPROVE_URL}`]: () => problem(409, "Conflict") });
    send("20 minutes a day");
    fireEvent.click(await screen.findByRole("button", { name: "Approve plan" }));
    expect(await screen.findByRole("alert")).toBeDefined();
    expect(button("Approve plan")).toBeDefined();
  });
});
