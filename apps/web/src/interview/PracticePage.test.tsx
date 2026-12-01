import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { PracticePage } from "./PracticePage";
import {
  PROPOSAL_ID,
  SESSION_ID,
  callsTo,
  cardsProposalJson,
  interviewDetailJson,
  json,
  listenForTasksChanged,
  mockMessageJson,
  problem,
  scorecardProposalJson,
  stubFetch,
  turnResponseJson,
} from "../lib/fetch-stub.fixture";

const OPENING = "Explain BFS and when it is optimal.";
const TURN_URL = `/api/interviews/${SESSION_ID}/turn`;
const HINT_URL = `/api/interviews/${SESSION_ID}/hint`;
const FINISH_URL = `/api/interviews/${SESSION_ID}/finish`;
const APPROVE_URL = `/api/proposals/${PROPOSAL_ID}/approve`;
const REJECT_URL = `/api/proposals/${PROPOSAL_ID}/reject`;

const cards = [
  { front: "When is BFS optimal?", back: "Unweighted shortest paths" },
  { front: "Dijkstra fails with?", back: "Negative edges" },
  { front: "Heapify cost?", back: "O(n)" },
];

const opened = (proposals: unknown[] = []) => interviewDetailJson([mockMessageJson("model", OPENING)], proposals);

const renderPractice = async (routes: Parameters<typeof stubFetch>[0] = {}) => {
  const fetchMock = stubFetch({ "GET /api/interviews": () => json([]), ...routes });
  render(<PracticePage />);
  await screen.findByRole("form", { name: "Start mock" });
  return fetchMock;
};

const startForm = () => within(screen.getByRole("form", { name: "Start mock" }));

const fillStart = (roundType: string, week: string) => {
  fireEvent.change(startForm().getByLabelText("Round"), { target: { value: roundType } });
  fireEvent.change(startForm().getByLabelText("Week"), { target: { value: week } });
  fireEvent.click(startForm().getByRole("button", { name: "Start mock" }));
};

const startMock = async (routes: Parameters<typeof stubFetch>[0] = {}, proposals: unknown[] = []) => {
  const fetchMock = await renderPractice({ "POST /api/interviews": () => json(opened(proposals), 201), ...routes });
  fillStart("dsa", "3");
  await screen.findByText(OPENING);
  return fetchMock;
};

const conversation = () => within(screen.getByRole("list", { name: "Conversation" }));

const answer = (text: string) => {
  fireEvent.change(screen.getByLabelText("Your answer"), { target: { value: text } });
  fireEvent.click(screen.getByRole("button", { name: "Send" }));
};

const button = (name: string) => screen.getByRole("button", { name });

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("PracticePage: start", () => {
  it("offers the six round types", async () => {
    await renderPractice();
    const options = within(startForm().getByLabelText("Round")).getAllByRole("option") as HTMLOptionElement[];
    expect(options.map((o) => o.value)).toEqual(["concept", "dsa", "system_design", "ai", "behavioural", "full_loop"]);
  });

  it.each([
    ["dsa", "3", { roundType: "dsa", week: 3 }],
    ["system_design", "12", { roundType: "system_design", week: 12 }],
    ["full_loop", "34", { roundType: "full_loop", week: 34 }],
  ])("Start mock posts %s week %s to /api/interviews", async (roundType, week, body) => {
    const fetchMock = await renderPractice({ "POST /api/interviews": () => json(opened(), 201) });
    fillStart(roundType, week);
    await waitFor(() => expect(callsTo(fetchMock, "POST", "/api/interviews")).toHaveLength(1));
    expect(callsTo(fetchMock, "POST", "/api/interviews")[0]).toMatchObject({ body, credentials: "include" });
  });

  it("shows the opening question in the conversation", async () => {
    await startMock();
    expect(conversation().getByText(OPENING)).toBeDefined();
  });

  it.each([
    ["week 0", "0"],
    ["week 35", "35"],
    ["a fractional week", "2.5"],
    ["an empty week", ""],
  ])("rejects %s without calling the api", async (_label, week) => {
    const fetchMock = await renderPractice();
    fillStart("dsa", week);
    await waitFor(() => expect(callsTo(fetchMock, "POST", "/api/interviews")).toHaveLength(0));
  });
});

describe("PracticePage: conversation", () => {
  it("renders model and user messages in order", async () => {
    await renderPractice({
      "POST /api/interviews": () =>
        json(interviewDetailJson([mockMessageJson("model", OPENING), mockMessageJson("user", "Layer by layer"), mockMessageJson("model", "What about weights?")]), 201),
    });
    fillStart("dsa", "3");
    await screen.findByText(OPENING);
    const items = conversation().getAllByRole("listitem");
    expect(items.map((li) => li.textContent)).toEqual([
      expect.stringContaining(OPENING),
      expect.stringContaining("Layer by layer"),
      expect.stringContaining("What about weights?"),
    ]);
  });

  it("Send posts the answer, shows it with the reply and clears the composer", async () => {
    const fetchMock = await startMock({ [`POST ${TURN_URL}`]: () => json(turnResponseJson("What about weighted graphs?")) });
    answer("Layer by layer from the source");
    expect(await conversation().findByText("What about weighted graphs?")).toBeDefined();
    expect(conversation().getByText("Layer by layer from the source")).toBeDefined();
    expect(callsTo(fetchMock, "POST", TURN_URL)[0]).toMatchObject({ body: { message: "Layer by layer from the source" }, credentials: "include" });
    expect((screen.getByLabelText("Your answer") as HTMLTextAreaElement).value).toBe("");
  });

  it.each([
    ["empty", ""],
    ["whitespace only", "   "],
    ["over 4000 characters", "a".repeat(4001)],
  ])("does not send an %s answer", async (_label, text) => {
    const fetchMock = await startMock();
    answer(text);
    await waitFor(() => expect(callsTo(fetchMock, "POST", TURN_URL)).toHaveLength(0));
  });

  it.each([
    ["Hint", HINT_URL, "Try a queue."],
    ["Finish", FINISH_URL, "Thanks, here is your scorecard."],
  ])("%s posts to %s and shows the reply", async (label, url, replyText) => {
    const fetchMock = await startMock({ [`POST ${url}`]: () => json(turnResponseJson(replyText)) });
    fireEvent.click(button(label));
    expect(await conversation().findByText(replyText)).toBeDefined();
    expect(callsTo(fetchMock, "POST", url)).toHaveLength(1);
    expect(callsTo(fetchMock, "POST", TURN_URL)).toHaveLength(0);
  });
});

describe("PracticePage: proposals", () => {
  it("shows a pending cards proposal and writes nothing until Approve", async () => {
    const fetchMock = await startMock({ [`POST ${TURN_URL}`]: () => json(turnResponseJson("Here are cards.", [cardsProposalJson(cards)])) });
    answer("Done");
    expect(await screen.findByText("Add 3 cards")).toBeDefined();
    expect(button("Approve")).toBeDefined();
    expect(button("Dismiss")).toBeDefined();
    expect(callsTo(fetchMock, "POST", APPROVE_URL)).toHaveLength(0);
    expect(callsTo(fetchMock, "POST", "/api/cards")).toHaveLength(0);
  });

  it("a proposal in the opening detail is shown too", async () => {
    await startMock({}, [cardsProposalJson(cards.slice(0, 2))]);
    expect(await screen.findByText("Add 2 cards")).toBeDefined();
  });

  it.each([
    ["Approve", APPROVE_URL, "approved", 1],
    ["Dismiss", REJECT_URL, "rejected", 0],
  ])("%s posts to %s, the proposal stops offering actions and Today hears of %s changes", async (label, url, status, todayRefreshes) => {
    const changed = listenForTasksChanged();
    const fetchMock = await startMock({
      [`POST ${TURN_URL}`]: () => json(turnResponseJson("Here are cards.", [cardsProposalJson(cards)])),
      [`POST ${url}`]: () => json(cardsProposalJson(cards, { status, decidedAt: "2026-11-30T05:00:00.000Z" })),
    });
    answer("Done");
    await screen.findByText("Add 3 cards");
    fireEvent.click(button(label));
    await waitFor(() => expect(callsTo(fetchMock, "POST", url)).toHaveLength(1));
    await waitFor(() => expect(screen.queryByRole("button", { name: "Approve" })).toBeNull());
    expect(screen.queryByRole("button", { name: "Dismiss" })).toBeNull();
    expect(changed).toHaveBeenCalledTimes(todayRefreshes);
  });

  it("approving a scorecard shows the five criteria and the signal", async () => {
    const fetchMock = await startMock({
      [`POST ${FINISH_URL}`]: () => json(turnResponseJson("Scorecard ready.", [scorecardProposalJson()])),
      [`POST ${APPROVE_URL}`]: () => json(scorecardProposalJson({ status: "approved", decidedAt: "2026-11-30T05:00:00.000Z" })),
    });
    fireEvent.click(button("Finish"));
    await screen.findByText("Scorecard ready.");
    fireEvent.click(button("Approve"));
    await waitFor(() => expect(callsTo(fetchMock, "POST", APPROVE_URL)).toHaveLength(1));
    const scorecard = within(await screen.findByRole("region", { name: "Scorecard" }));
    for (const name of ["Correctness", "Problem solving", "Communication", "Depth", "Hint handling"]) {
      expect(scorecard.getByText(name)).toBeDefined();
    }
    expect(scorecard.getByText(/borderline/i)).toBeDefined();
  });

  it("a failed approval shows an alert and keeps the actions", async () => {
    await startMock({
      [`POST ${TURN_URL}`]: () => json(turnResponseJson("Here are cards.", [cardsProposalJson(cards)])),
      [`POST ${APPROVE_URL}`]: () => problem(409, "Conflict"),
    });
    const changed = listenForTasksChanged();
    answer("Done");
    await screen.findByText("Add 3 cards");
    fireEvent.click(button("Approve"));
    expect(await screen.findByRole("alert")).toBeDefined();
    expect(button("Approve")).toBeDefined();
    expect(changed).not.toHaveBeenCalled();
  });
});

describe("PracticePage: errors", () => {
  it.each([
    ["start", 429, "Daily AI limit reached", /daily ai limit reached/i],
    ["start", 503, "AI is not configured", /not configured/i],
  ])("%s failing with %s shows a friendly alert", async (_step, status, title, message) => {
    await renderPractice({ "POST /api/interviews": () => problem(status, title) });
    fillStart("dsa", "3");
    expect((await screen.findByRole("alert")).textContent).toMatch(message);
  });

  it.each([
    ["Send", TURN_URL, 429, "Daily AI limit reached", /daily ai limit reached/i],
    ["Send", TURN_URL, 503, "AI is not configured", /not configured/i],
    ["Hint", HINT_URL, 429, "Daily AI limit reached", /daily ai limit reached/i],
    ["Finish", FINISH_URL, 503, "AI is not configured", /not configured/i],
  ])("%s failing with %s shows a friendly alert and keeps the thread", async (label, url, status, title, message) => {
    await startMock({ [`POST ${url}`]: () => problem(status, title) });
    if (label === "Send") answer("Layer by layer");
    else fireEvent.click(button(label));
    expect((await screen.findByRole("alert")).textContent).toMatch(message);
    expect(conversation().getByText(OPENING)).toBeDefined();
  });
});
