import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { ChatPage } from "./ChatPage";
import { applicationProposalJson, agentCardsProposalJson, callsTo, chatMessageJson, chatThreadJson, conversationJson, json, PROPOSAL_ID, problem, rescheduleProposalJson, roadmapProposalJson, sseChunk, sseResponse, sseStream, stubFetch, trackProposalJson } from "../lib/fetch-stub.fixture";
import { appliedRoute } from "../components/ProposalView";
import type { Proposal } from "@pgt/contracts";

type Routes = Parameters<typeof stubFetch>[0];

const first = conversationJson({ title: "Rust plans" });
const second = conversationJson({ title: "Guitar goals" });
const threadUrl = (id: string) => `/api/chat/${id}`;
const sendUrl = (id: string) => `/api/chat/${id}/messages`;

const renderChat = async (messages: unknown[] = [], routes: Routes = {}, conversationId: string | null = first.id, onConversation = vi.fn(), onApplied = vi.fn()) => {
  const fetchMock = stubFetch({
    [`GET ${threadUrl(first.id)}`]: () => json(chatThreadJson(first, messages)),
    [`GET ${threadUrl(second.id)}`]: () => json(chatThreadJson(second, [])),
    ...routes,
  });
  render(<ChatPage conversationId={conversationId} onConversation={onConversation} onApplied={onApplied} />);
  if (conversationId) await screen.findByRole("switch", { name: "Use my data" });
  return fetchMock;
};

const thread = () => within(screen.getByRole("list", { name: "Conversation" }));

const send = (text: string) => {
  fireEvent.change(screen.getByRole("textbox", { name: "Message" }), { target: { value: text } });
  fireEvent.click(screen.getByRole("button", { name: "Send" }));
};

const modelSays = async (text: string) => {
  await renderChat([chatMessageJson("user", "Hi"), chatMessageJson("model", text)]);
  await waitFor(() => expect(thread().getAllByRole("listitem")).toHaveLength(2));
  return thread().getAllByRole("listitem")[1]!;
};

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("ChatPage: conversations", () => {
  it("loads the thread of the given conversation", async () => {
    const fetchMock = await renderChat([chatMessageJson("user", "Hi"), chatMessageJson("model", "Hello")]);
    expect(await thread().findByText("Hello")).toBeDefined();
    expect(callsTo(fetchMock, "GET", threadUrl(first.id))).toHaveLength(1);
  });

  it("a null conversation starts empty and loads nothing", async () => {
    const fetchMock = await renderChat([], {}, null);
    expect(thread().queryAllByRole("listitem")).toHaveLength(0);
    expect(callsTo(fetchMock, "GET", threadUrl(first.id))).toHaveLength(0);
  });

  it("the first send in a new chat creates the conversation, reports it and streams the reply", async () => {
    const created = conversationJson();
    const onConversation = vi.fn();
    const changed = vi.fn();
    window.addEventListener("pgt:conversations-changed", changed);
    const fetchMock = await renderChat([], { "POST /api/chat": () => json(created, 201), [`POST ${sendUrl(created.id)}`]: () => sseResponse(sseChunk("delta", { text: "Hey" }), sseChunk("done", { messageId: "dededede-dede-4ede-8ede-ffffffffffff" })) }, null, onConversation);
    send("Hello");
    await waitFor(() => expect(onConversation).toHaveBeenCalledWith(created.id));
    expect(callsTo(fetchMock, "POST", "/api/chat")).toHaveLength(1);
    expect(await thread().findByText("Hey")).toBeDefined();
    expect(changed).toHaveBeenCalled();
    expect(callsTo(fetchMock, "GET", threadUrl(created.id))).toHaveLength(0);
    window.removeEventListener("pgt:conversations-changed", changed);
  });

  it("an unmounted page does not report the conversation it created", async () => {
    const created = conversationJson();
    const onConversation = vi.fn();
    let finishCreate: () => void = () => undefined;
    const pending = new Promise<void>((resolve) => {
      finishCreate = resolve;
    });
    const fetchMock = await renderChat([], { "POST /api/chat": async () => (await pending, json(created, 201)) }, null, onConversation);
    send("Hello");
    await waitFor(() => expect(callsTo(fetchMock, "POST", "/api/chat")).toHaveLength(1));
    cleanup();
    finishCreate();
    await waitFor(() => expect(callsTo(fetchMock, "POST", sendUrl(created.id))).toHaveLength(1));
    expect(onConversation).not.toHaveBeenCalled();
  });
});

describe("ChatPage: titles", () => {
  it.each([
    ["a short message", "How do I learn Rust?", "How do I learn Rust?"],
    ["extra whitespace", "  plan   my\n week  ", "plan my week"],
    ["a long message cut at a word", "Explain the difference between breadth first search and depth first search with examples", "Explain the difference between breadth first search and…"],
  ])("a new chat from %s is titled %j", async (_label, text, title) => {
    const created = conversationJson();
    const fetchMock = await renderChat([], { "POST /api/chat": () => json(created, 201), [`POST ${sendUrl(created.id)}`]: () => sseResponse(sseChunk("done", { messageId: "dededede-dede-4ede-8ede-ffffffffffff" })) }, null, vi.fn());
    send(text);
    await waitFor(() => expect(callsTo(fetchMock, "POST", "/api/chat")).toHaveLength(1));
    expect(callsTo(fetchMock, "POST", "/api/chat")[0]?.body).toEqual({ title, useMyData: true });
  });
});

describe("ChatPage: composer", () => {
  it("sends with an icon button and Enter, and Shift+Enter does not send", async () => {
    const fetchMock = await renderChat([], { [`POST ${sendUrl(first.id)}`]: () => sseResponse(sseChunk("done", { messageId: "dededede-dede-4ede-8ede-ffffffffffff" })) });
    const box = screen.getByRole("textbox", { name: "Message" });
    expect(screen.getByRole("button", { name: "Send" }).textContent).toBe("");
    fireEvent.change(box, { target: { value: "line" } });
    fireEvent.keyDown(box, { key: "Enter", shiftKey: true });
    expect(callsTo(fetchMock, "POST", sendUrl(first.id))).toHaveLength(0);
    fireEvent.keyDown(box, { key: "Enter" });
    await waitFor(() => expect(callsTo(fetchMock, "POST", sendUrl(first.id))).toHaveLength(1));
  });
});

describe("ChatPage: streaming", () => {
  it("shows the user message and streamed deltas progressively, then keeps the full reply", async () => {
    const stream = sseStream();
    const fetchMock = await renderChat([], { [`POST ${sendUrl(first.id)}`]: () => stream.response() });
    send("How do lifetimes work?");
    expect(await thread().findByText("How do lifetimes work?")).toBeDefined();
    stream.push(sseChunk("delta", { text: "Lifetimes " }));
    expect(await thread().findByText(/Lifetimes/)).toBeDefined();
    expect(thread().queryByText(/scope references/)).toBeNull();
    stream.push(sseChunk("delta", { text: "scope references." }));
    expect(await thread().findByText("Lifetimes scope references.")).toBeDefined();
    stream.push(sseChunk("done", { messageId: "dededede-dede-4ede-8ede-ffffffffffff" }));
    stream.close();
    await waitFor(() => expect((screen.getByRole("textbox", { name: "Message" }) as HTMLTextAreaElement).value).toBe(""));
    expect(thread().getByText("Lifetimes scope references.")).toBeDefined();
    expect(callsTo(fetchMock, "POST", sendUrl(first.id))[0]).toMatchObject({ body: { text: "How do lifetimes work?" }, credentials: "include" });
  });

  it("shows a thinking indicator from send until the first words arrive", async () => {
    const stream = sseStream();
    await renderChat([], { [`POST ${sendUrl(first.id)}`]: () => stream.response() });
    expect(screen.queryByRole("status", { name: "Assistant is thinking" })).toBeNull();
    send("Plan my week");
    const indicator = await thread().findByRole("status", { name: "Assistant is thinking" });
    expect(indicator.textContent).toMatch(/thinking/i);
    stream.push(sseChunk("delta", { text: "Here is" }));
    await waitFor(() => expect(screen.queryByRole("status", { name: "Assistant is thinking" })).toBeNull());
    stream.push(sseChunk("done", { messageId: "dededede-dede-4ede-8ede-ffffffffffff" }));
    stream.close();
  });

  it.each([["empty", ""], ["whitespace only", "   "], ["over 4000 characters", "a".repeat(4001)]])("does not send an %s message", async (_label, text) => {
    const fetchMock = await renderChat();
    send(text);
    await waitFor(() => expect(callsTo(fetchMock, "POST", sendUrl(first.id))).toHaveLength(0));
  });

  it.each([
    ["a 429", () => problem(429, "Daily AI limit reached"), /daily ai limit reached/i],
    ["a 503", () => problem(503, "AI is not configured"), /not configured/i],
    ["an error event", () => sseResponse(sseChunk("delta", { text: "Half" }), sseChunk("error", { title: "The assistant is unavailable" })), /unavailable/i],
  ])("%s shows an alert and keeps the thread", async (_label, reply, message) => {
    await renderChat([chatMessageJson("model", "Earlier reply")], { [`POST ${sendUrl(first.id)}`]: reply });
    await thread().findByText("Earlier reply");
    send("Hi");
    expect((await screen.findByRole("alert")).textContent).toMatch(message);
    expect(thread().getByText("Earlier reply")).toBeDefined();
    expect(screen.queryByRole("dialog", { name: "Bubble pop" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Play Bubble pop" }));
    const game = within(screen.getByRole("region", { name: "Chat" })).getByRole("dialog", { name: "Bubble pop" });
    expect(within(game).getByLabelText("3 lives")).toBeDefined();
    fireEvent.keyDown(game, { key: "Escape" });
    expect(screen.queryByRole("dialog", { name: "Bubble pop" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Play Bubble pop" }));
    fireEvent.click(within(screen.getByRole("dialog", { name: "Bubble pop" })).getByRole("button", { name: "Close game" }));
    expect(screen.queryByRole("dialog", { name: "Bubble pop" })).toBeNull();
  });

  it("Try again resends the failed message and clears the error", async () => {
    let attempts = 0;
    const retried = () => sseResponse(sseChunk("delta", { text: "Back again" }), sseChunk("done", { messageId: "dededede-dede-4ede-8ede-eeeeeeeeeeee" }));
    const fetchMock = await renderChat([], {
      [`POST ${sendUrl(first.id)}`]: () => {
        attempts += 1;
        return attempts === 1 ? problem(502, "Bad Gateway") : retried();
      },
    });
    send("Hello?");
    expect((await screen.findByRole("alert")).textContent).toBe("Couldn't reach the assistant. Try again in a moment.");
    expect(thread().queryByText("Hello?")).toBeNull();
    expect((screen.getByRole("textbox", { name: "Message" }) as HTMLTextAreaElement).value).toBe("Hello?");
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await thread().findByText("Back again")).toBeDefined();
    expect(thread().getAllByText("Hello?")).toHaveLength(1);
    expect(screen.queryByRole("alert")).toBeNull();
    expect(callsTo(fetchMock, "POST", sendUrl(first.id)).map((call) => call.body)).toEqual([{ text: "Hello?" }, { text: "Hello?" }]);
  });
});

describe("ChatPage: markdown", () => {
  it("renders **bold** as strong", async () => {
    const reply = await modelSays("This is **bold** text");
    expect(within(reply).getByText("bold").tagName).toBe("STRONG");
  });

  it.each([
    ["script", "Hi <script>window.pwned = 1</script>", "script"],
    ["img onerror", 'Hi <img src="x" onerror="window.pwned = 1">', "img"],
    ["iframe", 'Hi <iframe src="https://evil.example"></iframe>', "iframe"],
  ])("never renders raw %s as an element", async (_label, text, tag) => {
    const reply = await modelSays(text);
    expect(reply.querySelector(tag)).toBeNull();
    expect(document.querySelector(`[onerror]`)).toBeNull();
    expect((window as unknown as { pwned?: number }).pwned).toBeUndefined();
  });

  it("renders https links with rel noopener noreferrer", async () => {
    const reply = await modelSays("See [the docs](https://doc.rust-lang.org/book/)");
    const link = within(reply).getByRole("link", { name: "the docs" });
    expect(link.getAttribute("href")).toBe("https://doc.rust-lang.org/book/");
    expect(link.getAttribute("rel")).toBe("noopener noreferrer");
  });

  it.each([
    ["a plain link", "See [the docs](https://doc.rust-lang.org/book/)", "the docs", "https://doc.rust-lang.org/book/", "doc.rust-lang.org"],
    ["a link disguised as another site", "Log in at [https://bank.example](https://evil.example/login)", "https://bank.example", "https://evil.example/login", "evil.example"],
    ["a link hiding its host behind userinfo", "[bank](https://bank.example@evil.example/login)", "bank", "https://bank.example@evil.example/login", "evil.example"],
  ])("shows the real host right after %s, outside the link", async (_label, text, name, href, host) => {
    const reply = await modelSays(text);
    const link = within(reply).getByRole("link", { name });
    expect(link.getAttribute("href")).toBe(href);
    const hostLabel = within(reply).getByText(host);
    expect(link.contains(hostLabel)).toBe(false);
    expect(link.compareDocumentPosition(hostLabel) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it.each([
    ["javascript", "[click me](javascript:alert(1))"],
    ["http", "[click me](http://plain.example.com)"],
    ["data", "[click me](data:text/html,hi)"],
  ])("renders a %s: link as text, not a link", async (_label, text) => {
    const reply = await modelSays(text);
    expect(within(reply).queryByRole("link")).toBeNull();
    expect(within(reply).getByText(/click me/)).toBeDefined();
    expect(reply.innerHTML).not.toContain("javascript:");
  });
});

describe("ChatPage: Use my data", () => {
  it("is an unchecked switch by default, sitting with the composer below the thread", async () => {
    await renderChat();
    const toggle = screen.getByRole("switch", { name: "Use my data" });
    expect(toggle.getAttribute("aria-checked")).toBe("false");
    expect(within(screen.getByRole("list", { name: "Conversation" }).parentElement!).queryByRole("switch")).toBeNull();
    expect(toggle.parentElement!.contains(screen.getByRole("form", { name: "Send message" }))).toBe(true);
  });

  it.each([
    [false, true],
    [true, false],
  ])("from %s, toggling PATCHes useMyData %s", async (from, to) => {
    const conversation = { ...first, useMyData: from };
    const fetchMock = await renderChat([], { [`GET ${threadUrl(first.id)}`]: () => json(chatThreadJson(conversation, [])), [`PATCH ${threadUrl(first.id)}`]: () => json({ ...conversation, useMyData: to }) });
    const toggle = screen.getByRole("switch", { name: "Use my data" });
    await waitFor(() => expect(toggle.getAttribute("aria-checked")).toBe(String(from)));
    fireEvent.click(toggle);
    await waitFor(() => expect(callsTo(fetchMock, "PATCH", threadUrl(first.id))).toEqual([expect.objectContaining({ body: { useMyData: to } })]));
    await waitFor(() => expect(toggle.getAttribute("aria-checked")).toBe(String(to)));
  });
});

describe("ChatPage: assistant proposals", () => {
  const ops = [
    { op: "update_phase", phase: 2, name: "DSA" },
    { op: "add_week", topics: "Graphs, BFS", phase: 2 },
    { op: "delete_week", week: 9 },
  ];
  const proposal = roadmapProposalJson(ops, { payload: { summary: "Rename phase 2 and add a graphs week", ops } });
  const approveUrl = `/api/proposals/${PROPOSAL_ID}/approve`;
  const rejectUrl = `/api/proposals/${PROPOSAL_ID}/reject`;

  const renderWithProposal = (routes: Routes = {}) =>
    renderChat([], { [`GET ${threadUrl(first.id)}`]: () => json(chatThreadJson(first, [chatMessageJson("model", "Approve it below.")], [proposal])), ...routes });

  it("shows a pending roadmap proposal from the thread in plain words", async () => {
    await renderWithProposal();
    const card = await screen.findByRole("region", { name: "Proposed roadmap" });
    expect(within(card).getByText("Rename phase 2 and add a graphs week")).toBeDefined();
    expect(within(card).getByText('Phase 2: set name "DSA"')).toBeDefined();
    expect(within(card).getByText("Add a week to phase 2: Graphs, BFS")).toBeDefined();
    expect(within(card).getByText("Delete week 9 and its tasks")).toBeDefined();
  });

  it.each([
    ["Approve roadmap", approveUrl, "approved", "Roadmap approved"],
    ["Dismiss", rejectUrl, "rejected", "Roadmap dismissed"],
  ])("%s calls the proposal endpoint and shows the result", async (button, url, status, shown) => {
    const fetchMock = await renderWithProposal({ [`POST ${url}`]: () => json({ ...proposal, status, decidedAt: "2026-11-30T04:01:00.000Z" }) });
    fireEvent.click(await screen.findByRole("button", { name: button }));
    expect(await screen.findByText(shown)).toBeDefined();
    expect(callsTo(fetchMock, "POST", url)).toHaveLength(1);
  });

  it("approving shows Applying on the card, then hands the applied proposal on so the app can open it", async () => {
    let finish: () => void = () => undefined;
    const held = new Promise<void>((resolve) => {
      finish = resolve;
    });
    const onApplied = vi.fn();
    await renderChat([], { [`GET ${threadUrl(first.id)}`]: () => json(chatThreadJson(first, [], [proposal])), [`POST ${approveUrl}`]: async () => (await held, json({ ...proposal, status: "approved", decidedAt: "2026-11-30T04:01:00.000Z" })) }, first.id, vi.fn(), onApplied);
    fireEvent.click(await screen.findByRole("button", { name: "Approve roadmap" }));
    const card = screen.getByRole("region", { name: "Proposed roadmap" });
    expect(within(card).getByRole("status").textContent).toMatch(/applying/i);
    expect(onApplied).not.toHaveBeenCalled();
    finish();
    expect(await within(card).findByText(/opening customize/i)).toBeDefined();
    await waitFor(() => expect(onApplied).toHaveBeenCalledWith(expect.objectContaining({ id: PROPOSAL_ID, status: "approved" })), { timeout: 3000 });
  });

  it("dismissing never hands anything on", async () => {
    const onApplied = vi.fn();
    await renderChat([], { [`GET ${threadUrl(first.id)}`]: () => json(chatThreadJson(first, [], [proposal])), [`POST ${rejectUrl}`]: () => json({ ...proposal, status: "rejected", decidedAt: "2026-11-30T04:01:00.000Z" }) }, first.id, vi.fn(), onApplied);
    fireEvent.click(await screen.findByRole("button", { name: "Dismiss" }));
    expect(await screen.findByText("Roadmap dismissed")).toBeDefined();
    await new Promise((resolve) => setTimeout(resolve, 1200));
    expect(onApplied).not.toHaveBeenCalled();
  });

  it("shows why approving failed and keeps the buttons", async () => {
    await renderWithProposal({ [`POST ${approveUrl}`]: () => problem(404, "Not Found") });
    fireEvent.click(await screen.findByRole("button", { name: "Approve roadmap" }));
    expect((await screen.findByRole("alert")).textContent).toBe("That change no longer fits. Ask the assistant again.");
    expect(screen.getByRole("button", { name: "Approve roadmap" })).toBeDefined();
  });

  it("shows proposals that arrive with the streamed reply", async () => {
    await renderChat([], {
      [`POST ${sendUrl(first.id)}`]: () => sseResponse(sseChunk("delta", { text: "Done. Approve below." }), sseChunk("done", { messageId: "dededede-dede-4ede-8ede-ffffffffffff", proposals: [proposal] })),
    });
    send("Rename phase 2 to DSA");
    expect(await screen.findByRole("region", { name: "Proposed roadmap" })).toBeDefined();
    expect(await thread().findByText("Done. Approve below.")).toBeDefined();
  });
});

describe("appliedRoute", () => {
  it.each([
    ["roadmap", roadmapProposalJson([]), "/roadmap/edit", "Customize"],
    ["reschedule", rescheduleProposalJson(), "/roadmap", "Plan"],
    ["cards", agentCardsProposalJson(), "/learn/review", "Review"],
    ["application", applicationProposalJson(), "/career", "Career"],
    ["track", trackProposalJson(), "/", "Today"],
  ])("an approved %s opens %s (%s)", (_kind, proposal, path, label) => {
    expect(appliedRoute(proposal as unknown as Proposal)).toEqual({ path, label });
  });
});
