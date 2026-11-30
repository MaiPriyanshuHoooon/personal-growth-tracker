import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { RevisePage } from "./RevisePage";
import { addDays, callsTo, json, never, problem, stubFetch } from "../lib/fetch-stub.fixture";

const TODAY = "2026-11-30";
const DUE_URL = `/api/revision/due?date=${TODAY}`;

type CardJson = { id: string; topic: string; front: string; back: string; [field: string]: unknown };

const cardJson = (overrides: Partial<CardJson> = {}): CardJson => ({
  id: "88888888-8888-4888-8888-888888888888",
  topic: "Graphs",
  front: "When is BFS optimal?",
  back: "Unweighted shortest paths",
  step: 0,
  dueOn: TODAY,
  pool: "active",
  source: "manual",
  resolveFromBlank: false,
  createdAt: "2026-11-29T04:00:00.000Z",
  ...overrides,
});

const gapJson = (overrides: Record<string, unknown> = {}) => ({
  id: "99999999-9999-4999-8999-999999999999",
  topic: "Union find",
  note: "Forgot path compression",
  status: "open",
  cardId: null,
  createdAt: "2026-11-29T04:00:00.000Z",
  ...overrides,
});

const BFS = cardJson();
const HEAP = cardJson({ id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", topic: "Heaps", front: "Heapify cost?", back: "O(n)" });
const DP = cardJson({ id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", topic: "DP", front: "Knapsack state?", back: "index and capacity", step: 3, resolveFromBlank: true });
const MONTHLY = cardJson({ id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc", topic: "Tries", front: "Trie insert cost?", back: "O(length)", step: 4, pool: "monthly" });

const upcomingJson = (counts: number[] = [0, 0, 0, 0, 0, 0, 0]) => counts.map((count, i) => ({ date: addDays(TODAY, i + 1), count }));

const dueJson = (due: CardJson[], cumulative: CardJson[] = [], upcoming = upcomingJson()) => ({ date: TODAY, due, cumulative, upcoming });

const reviewUrl = (id: string) => `/api/cards/${id}/review`;

const renderRevise = async (due: CardJson[], routes: Parameters<typeof stubFetch>[0] = {}, cumulative: CardJson[] = []) => {
  const fetchMock = stubFetch({
    [`GET ${DUE_URL}`]: () => json(dueJson(due, cumulative)),
    "GET /api/gaps": () => json([]),
    ...routes,
  });
  render(<RevisePage today={TODAY} />);
  if (due.length) await screen.findByText(due[0]!.front);
  else await screen.findByText("All caught up");
  return fetchMock;
};

const button = (name: string) => screen.getByRole("button", { name });

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("RevisePage: session", () => {
  it("shows All caught up when nothing is due", async () => {
    const fetchMock = await renderRevise([]);
    expect(callsTo(fetchMock, "GET", DUE_URL)).toHaveLength(1);
    expect(screen.queryByRole("button", { name: "Show answer" })).toBeNull();
  });

  it("shows the first card's front and hides the back until Show answer", async () => {
    await renderRevise([BFS, HEAP]);
    expect(screen.queryByText(BFS.back)).toBeNull();
    expect(screen.queryByRole("button", { name: "Got it" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Missed" })).toBeNull();
    fireEvent.click(button("Show answer"));
    expect(screen.getByText(BFS.back)).toBeDefined();
    expect(button("Got it")).toBeDefined();
    expect(button("Missed")).toBeDefined();
  });

  it.each([
    ["Got it", "pass"],
    ["Missed", "miss"],
  ])("%s posts grade %s and moves to the next card", async (label, grade) => {
    const fetchMock = await renderRevise([BFS, HEAP], { [`POST ${reviewUrl(BFS.id)}`]: () => json({ ...BFS, step: 1 }) });
    fireEvent.click(button("Show answer"));
    fireEvent.click(button(label));
    expect(await screen.findByText(HEAP.front)).toBeDefined();
    expect(screen.queryByText(BFS.front)).toBeNull();
    expect(screen.queryByText(HEAP.back)).toBeNull();
    await waitFor(() => expect(callsTo(fetchMock, "POST", reviewUrl(BFS.id))).toHaveLength(1));
    const [call] = callsTo(fetchMock, "POST", reviewUrl(BFS.id));
    expect(call).toMatchObject({ body: { grade }, credentials: "include" });
  });

  it("moves on optimistically before the server answers", async () => {
    await renderRevise([BFS, HEAP], { [`POST ${reviewUrl(BFS.id)}`]: never });
    fireEvent.click(button("Show answer"));
    fireEvent.click(button("Got it"));
    expect(screen.getByText(HEAP.front)).toBeDefined();
  });

  it("reaches All caught up after the last card", async () => {
    await renderRevise([BFS], { [`POST ${reviewUrl(BFS.id)}`]: () => json({ ...BFS, step: 1 }) });
    fireEvent.click(button("Show answer"));
    fireEvent.click(button("Got it"));
    expect(await screen.findByText("All caught up")).toBeDefined();
  });

  it.each([
    ["server error", () => problem(500, "Internal Server Error")],
    ["not found", () => problem(404, "Not Found")],
  ])("a failed review (%s) brings the card back and shows an alert", async (_label, reply) => {
    await renderRevise([BFS, HEAP], { [`POST ${reviewUrl(BFS.id)}`]: reply });
    fireEvent.click(button("Show answer"));
    fireEvent.click(button("Got it"));
    expect(await screen.findByRole("alert")).toBeDefined();
    expect(screen.getByText(BFS.front)).toBeDefined();
  });

  it.each([
    ["a card flagged resolveFromBlank", DP, true],
    ["a regular card", BFS, false],
  ])("%s shows the Re-solve from blank badge: %s", async (_label, card, shown) => {
    await renderRevise([card]);
    expect(screen.queryByText("Re-solve from blank") !== null).toBe(shown);
  });

  it("load failure shows an alert", async () => {
    stubFetch({ [`GET ${DUE_URL}`]: () => problem(500, "Internal Server Error"), "GET /api/gaps": () => json([]) });
    render(<RevisePage today={TODAY} />);
    expect(await screen.findByRole("alert")).toBeDefined();
    expect(screen.queryByText("All caught up")).toBeNull();
  });
});

describe("RevisePage: cumulative and upcoming", () => {
  it.each([
    ["with monthly cards", [MONTHLY], true],
    ["without monthly cards", [], false],
  ])("the cumulative section shows %s: %s", async (_label, cumulative, shown) => {
    await renderRevise([BFS], {}, cumulative);
    const heading = screen.queryByRole("heading", { name: /cumulative/i });
    expect(heading !== null).toBe(shown);
    expect(screen.queryByText(MONTHLY.front) !== null).toBe(shown);
  });

  it("shows a 7-day strip from upcoming", async () => {
    stubFetch({
      [`GET ${DUE_URL}`]: () => json(dueJson([], [], upcomingJson([2, 0, 0, 0, 0, 1, 0]))),
      "GET /api/gaps": () => json([]),
    });
    render(<RevisePage today={TODAY} />);
    const strip = await screen.findByRole("list", { name: "Next 7 days" });
    const days = within(strip).getAllByRole("listitem");
    expect(days).toHaveLength(7);
    expect(days[0]!.textContent).toContain("2");
    expect(days[5]!.textContent).toContain("1");
  });
});

describe("RevisePage: add card", () => {
  const form = () => within(screen.getByRole("form", { name: "Add card" }));

  const fill = (topic: string, front: string, back: string) => {
    fireEvent.change(form().getByLabelText("Topic"), { target: { value: topic } });
    fireEvent.change(form().getByLabelText("Front"), { target: { value: front } });
    fireEvent.change(form().getByLabelText("Back"), { target: { value: back } });
    fireEvent.click(form().getByRole("button", { name: "Add" }));
  };

  it("posts topic, front and back to /api/cards", async () => {
    const created = cardJson({ topic: "Trees", front: "Inorder of BST?", back: "Sorted", dueOn: addDays(TODAY, 1) });
    const fetchMock = await renderRevise([], { "POST /api/cards": () => json(created, 201) });
    fill("Trees", "Inorder of BST?", "Sorted");
    await waitFor(() => expect(callsTo(fetchMock, "POST", "/api/cards")).toHaveLength(1));
    expect(callsTo(fetchMock, "POST", "/api/cards")[0]?.body).toEqual({ topic: "Trees", front: "Inorder of BST?", back: "Sorted" });
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it.each([
    ["empty topic", "", "Q", "A"],
    ["empty front", "Trees", "", "A"],
    ["empty back", "Trees", "Q", ""],
    ["whitespace front", "Trees", "   ", "A"],
    ["topic over 80 characters", "x".repeat(81), "Q", "A"],
  ])("rejects %s without calling the api", async (_label, topic, front, back) => {
    const fetchMock = await renderRevise([]);
    fill(topic, front, back);
    await waitFor(() => expect(callsTo(fetchMock, "POST", "/api/cards")).toHaveLength(0));
  });

  it("shows a create failure in an alert", async () => {
    await renderRevise([], { "POST /api/cards": () => problem(400, "Bad Request") });
    fill("Trees", "Q", "A");
    expect(await screen.findByRole("alert")).toBeDefined();
  });
});

describe("RevisePage: gaps", () => {
  const gapItem = (topic: string) => screen.getAllByRole("listitem").find((li) => within(li).queryByText(topic)) as HTMLElement;

  it("adds a gap", async () => {
    const created = gapJson({ topic: "Segment trees", note: "Lazy propagation" });
    let gaps: unknown[] = [];
    const fetchMock = await renderRevise([], {
      "GET /api/gaps": () => json(gaps),
      "POST /api/gaps": () => {
        gaps = [created];
        return json(created, 201);
      },
    });
    const form = within(screen.getByRole("form", { name: "Add gap" }));
    fireEvent.change(form.getByLabelText("Topic"), { target: { value: "Segment trees" } });
    fireEvent.change(form.getByLabelText("Note"), { target: { value: "Lazy propagation" } });
    fireEvent.click(form.getByRole("button", { name: "Add gap" }));
    expect(await screen.findByText("Segment trees")).toBeDefined();
    expect(callsTo(fetchMock, "POST", "/api/gaps")[0]?.body).toEqual({ topic: "Segment trees", note: "Lazy propagation" });
  });

  it("Make card posts front and back to /api/gaps/:id/card and the gap stops offering it", async () => {
    const gap = gapJson();
    let gaps: unknown[] = [gap];
    const url = `/api/gaps/${gap.id}/card`;
    const fetchMock = await renderRevise([], {
      "GET /api/gaps": () => json(gaps),
      [`POST ${url}`]: () => {
        const card = cardJson({ topic: gap.topic, front: "Find with?", back: "Path compression", source: "gap" });
        gaps = [{ ...gap, status: "carded", cardId: card.id }];
        return json(card, 201);
      },
    });
    await screen.findByText(gap.topic);
    fireEvent.click(within(gapItem(gap.topic)).getByRole("button", { name: "Make card" }));
    const form = within(screen.getByRole("form", { name: `Make card from ${gap.topic}` }));
    fireEvent.change(form.getByLabelText("Front"), { target: { value: "Find with?" } });
    fireEvent.change(form.getByLabelText("Back"), { target: { value: "Path compression" } });
    fireEvent.click(form.getByRole("button", { name: "Save card" }));
    await waitFor(() => expect(callsTo(fetchMock, "POST", url)).toHaveLength(1));
    expect(callsTo(fetchMock, "POST", url)[0]?.body).toEqual({ front: "Find with?", back: "Path compression" });
    await waitFor(() => expect(within(gapItem(gap.topic)).queryByRole("button", { name: "Make card" })).toBeNull());
  });

  it("a carded gap does not offer Make card", async () => {
    await renderRevise([], { "GET /api/gaps": () => json([gapJson({ status: "carded", cardId: BFS.id })]) });
    await screen.findByText("Union find");
    expect(screen.queryByRole("button", { name: "Make card" })).toBeNull();
  });
});
