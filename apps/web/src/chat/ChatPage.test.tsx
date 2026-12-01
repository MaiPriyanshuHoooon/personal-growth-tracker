import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { ChatPage } from "./ChatPage";
import { callsTo, chatMessageJson, chatThreadJson, conversationJson, json, problem, sseChunk, sseResponse, sseStream, stubFetch } from "../lib/fetch-stub.fixture";

type Routes = Parameters<typeof stubFetch>[0];

const first = conversationJson({ title: "Rust plans" });
const second = conversationJson({ title: "Guitar goals" });
const threadUrl = (id: string) => `/api/chat/${id}`;
const sendUrl = (id: string) => `/api/chat/${id}/messages`;

const renderChat = async (messages: unknown[] = [], routes: Routes = {}, conversations: Record<string, unknown>[] = [first, second]) => {
  const fetchMock = stubFetch({
    "GET /api/chat": () => json(conversations),
    ...Object.fromEntries(conversations.map((c) => [`GET ${threadUrl(c.id as string)}`, () => json(chatThreadJson(c, c === conversations[0] ? messages : []))])),
    ...routes,
  });
  render(<ChatPage />);
  await screen.findByRole("list", { name: "Conversations" });
  if (conversations.length) await screen.findByRole("list", { name: "Conversation" });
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
  it("lists conversations and opens the most recent one", async () => {
    const fetchMock = await renderChat([chatMessageJson("user", "Hi"), chatMessageJson("model", "Hello")]);
    const conversations = within(screen.getByRole("list", { name: "Conversations" }));
    expect(conversations.getByText("Rust plans")).toBeDefined();
    expect(conversations.getByText("Guitar goals")).toBeDefined();
    expect(await thread().findByText("Hello")).toBeDefined();
    expect(callsTo(fetchMock, "GET", threadUrl(first.id))).toHaveLength(1);
  });

  it("picking another conversation loads its thread", async () => {
    const fetchMock = await renderChat();
    fireEvent.click(within(screen.getByRole("list", { name: "Conversations" })).getByText("Guitar goals"));
    await waitFor(() => expect(callsTo(fetchMock, "GET", threadUrl(second.id))).toHaveLength(1));
  });

  it("New chat creates a conversation and opens it", async () => {
    const created = conversationJson();
    const fetchMock = await renderChat([], { "POST /api/chat": () => json(created, 201), [`GET ${threadUrl(created.id)}`]: () => json(chatThreadJson(created)) }, []);
    fireEvent.click(screen.getByRole("button", { name: "New chat" }));
    await waitFor(() => expect(callsTo(fetchMock, "POST", "/api/chat")).toHaveLength(1));
    expect(callsTo(fetchMock, "POST", "/api/chat")[0]).toMatchObject({ credentials: "include" });
    expect(await within(screen.getByRole("list", { name: "Conversations" })).findByText("New chat")).toBeDefined();
    expect(await screen.findByRole("list", { name: "Conversation" })).toBeDefined();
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

  it("disables switching conversations while a reply streams and enables it once done", async () => {
    const stream = sseStream();
    const fetchMock = await renderChat([], { [`POST ${sendUrl(first.id)}`]: () => stream.response() });
    const switches = () => within(screen.getByRole("list", { name: "Conversations" })).getAllByRole("button") as HTMLButtonElement[];
    send("How do lifetimes work?");
    stream.push(sseChunk("delta", { text: "Lifetimes " }));
    await thread().findByText(/Lifetimes/);
    switches().forEach((button) => expect(button.disabled).toBe(true));
    fireEvent.click(within(screen.getByRole("list", { name: "Conversations" })).getByText("Guitar goals"));
    expect(callsTo(fetchMock, "GET", threadUrl(second.id))).toHaveLength(0);
    stream.push(sseChunk("done", { messageId: "dededede-dede-4ede-8ede-ffffffffffff" }));
    stream.close();
    await waitFor(() => switches().forEach((button) => expect(button.disabled).toBe(false)));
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
  it("is an unchecked switch by default", async () => {
    await renderChat();
    expect(screen.getByRole("switch", { name: "Use my data" }).getAttribute("aria-checked")).toBe("false");
  });

  it.each([
    [false, true],
    [true, false],
  ])("from %s, toggling PATCHes useMyData %s", async (from, to) => {
    const conversation = { ...first, useMyData: from };
    const fetchMock = await renderChat([], { [`PATCH ${threadUrl(first.id)}`]: () => json({ ...conversation, useMyData: to }) }, [conversation, second]);
    const toggle = screen.getByRole("switch", { name: "Use my data" });
    await waitFor(() => expect(toggle.getAttribute("aria-checked")).toBe(String(from)));
    fireEvent.click(toggle);
    await waitFor(() => expect(callsTo(fetchMock, "PATCH", threadUrl(first.id))).toEqual([expect.objectContaining({ body: { useMyData: to } })]));
    await waitFor(() => expect(toggle.getAttribute("aria-checked")).toBe(String(to)));
  });
});
