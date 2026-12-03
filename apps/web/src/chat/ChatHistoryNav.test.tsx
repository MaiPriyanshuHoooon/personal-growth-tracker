import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createConversation } from "../lib/api";
import { ChatHistoryNav, notifyConversationsChanged } from "./ChatHistoryNav";
import { callsTo, conversationJson, json, problem, stubFetch } from "../lib/fetch-stub.fixture";

const older = conversationJson({ title: "Older chat", updatedAt: "2026-11-01T04:00:00.000Z" });
const newer = conversationJson({ title: "Newer chat", updatedAt: "2026-11-20T04:00:00.000Z" });

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("ChatHistoryNav", () => {
  it("lists New chat first, then conversations newest first", async () => {
    stubFetch({ "GET /api/chat": () => json([older, newer]) });
    render(<ChatHistoryNav activeId={null} onOpen={vi.fn()} />);
    await screen.findByText("Newer chat");
    const rows = screen.getAllByRole("button", { name: /^(?!Options).*chat$/ });
    expect(rows.map((button) => button.textContent)).toEqual(["New chat", "Newer chat", "Older chat"]);
    expect(screen.getAllByRole("button", { name: /^Options for/ })).toHaveLength(2);
  });

  it.each([
    ["New chat", null],
    ["Older chat", older.id],
  ])("opening %s reports %s", async (name, id) => {
    stubFetch({ "GET /api/chat": () => json([older, newer]) });
    const onOpen = vi.fn();
    render(<ChatHistoryNav activeId={newer.id} onOpen={onOpen} />);
    await screen.findByText("Newer chat");
    fireEvent.click(screen.getByRole("button", { name }));
    expect(onOpen).toHaveBeenCalledWith(id);
    expect(screen.getByRole("button", { name: "Newer chat" }).getAttribute("aria-current")).toBe("page");
  });

  it("refetches when conversations change", async () => {
    const fetchMock = stubFetch({ "GET /api/chat": () => json([older]), "POST /api/chat": () => json(newer, 201) });
    render(<ChatHistoryNav activeId={null} onOpen={vi.fn()} />);
    await screen.findByText("Older chat");
    await createConversation();
    act(() => notifyConversationsChanged());
    await waitFor(() => expect(callsTo(fetchMock, "GET", "/api/chat")).toHaveLength(2));
  });
});

describe("ChatHistoryNav: rename and delete", () => {
  const url = (id: string) => `/api/chat/${id}`;
  const options = (title: string) => fireEvent.click(screen.getByRole("button", { name: `Options for ${title}` }));
  const renderNav = async (routes: Parameters<typeof stubFetch>[0] = {}, activeId: string | null = newer.id) => {
    const fetchMock = stubFetch({
      "GET /api/chat": () => json([older, newer]),
      ...routes,
    });
    const onOpen = vi.fn();
    render(<ChatHistoryNav activeId={activeId} onOpen={onOpen} />);
    await screen.findByText("Older chat");
    return { fetchMock, onOpen };
  };

  it("renames a chat on Enter and shows the new title", async () => {
    const { fetchMock } = await renderNav({
      [`PATCH ${url(older.id)}`]: () => json({ ...older, title: "Rust notes" }),
    });
    options("Older chat");
    fireEvent.click(screen.getByRole("menuitem", { name: "Rename" }));
    const field = screen.getByRole("textbox", {
      name: "Chat name",
    }) as HTMLInputElement;
    expect(field.value).toBe("Older chat");
    expect(document.activeElement).toBe(field);
    expect([field.selectionStart, field.selectionEnd]).toEqual([0, "Older chat".length]);
    fireEvent.change(field, { target: { value: "  Rust notes " } });
    fireEvent.submit(field.form!);
    expect(await screen.findByRole("button", { name: "Rust notes" })).toBeDefined();
    expect(callsTo(fetchMock, "PATCH", url(older.id))[0]).toMatchObject({
      body: { title: "Rust notes" },
    });
  });

  it.each([
    ["Escape", (field: HTMLElement) => fireEvent.keyDown(field, { key: "Escape" })],
    [
      "an empty name",
      (field: HTMLElement) => {
        fireEvent.change(field, { target: { value: "   " } });
        fireEvent.submit((field as HTMLInputElement).form!);
      },
    ],
  ])("%s keeps the old title without saving", async (_label, finish) => {
    const { fetchMock } = await renderNav();
    options("Older chat");
    fireEvent.click(screen.getByRole("menuitem", { name: "Rename" }));
    finish(screen.getByRole("textbox", { name: "Chat name" }));
    expect(await screen.findByRole("button", { name: "Older chat" })).toBeDefined();
    expect(callsTo(fetchMock, "PATCH", url(older.id))).toHaveLength(0);
  });

  it.each([
    ["the open chat goes back to a new chat", newer, [null]],
    ["another chat stays where you are", older, []],
  ])("deleting %s", async (_label, target, opened) => {
    const { fetchMock, onOpen } = await renderNav({
      [`DELETE ${url(target.id)}`]: () => new Response(null, { status: 204 }),
    });
    options(target.title);
    fireEvent.click(screen.getByRole("menuitem", { name: "Delete" }));
    expect(callsTo(fetchMock, "DELETE", url(target.id))).toHaveLength(0);
    const confirm = screen.getByRole("alertdialog", { name: "Delete chat?" });
    expect(confirm.textContent).toContain(target.title);
    fireEvent.click(within(confirm).getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(screen.queryByRole("button", { name: target.title })).toBeNull());
    expect(callsTo(fetchMock, "DELETE", url(target.id))).toHaveLength(1);
    expect(onOpen.mock.calls.map((call) => call[0])).toEqual(opened);
  });

  it("the dots open a menu with Rename and Delete that closes on Escape or a click outside", async () => {
    await renderNav();
    const dots = screen.getByRole("button", { name: "Options for Older chat" });
    expect(dots.getAttribute("aria-haspopup")).toBe("menu");
    fireEvent.click(dots);
    expect(dots.getAttribute("aria-expanded")).toBe("true");
    expect(within(screen.getByRole("menu")).getAllByRole("menuitem").map((item) => item.textContent)).toEqual(["Rename", "Delete"]);
    fireEvent.keyDown(screen.getByRole("menu"), { key: "Escape" });
    expect(screen.queryByRole("menu")).toBeNull();
    fireEvent.click(dots);
    fireEvent.pointerDown(document.body);
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("cancelling a delete keeps the chat", async () => {
    const { fetchMock } = await renderNav();
    options("Older chat");
    fireEvent.click(screen.getByRole("menuitem", { name: "Delete" }));
    fireEvent.click(within(screen.getByRole("alertdialog", { name: "Delete chat?" })).getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(screen.getByRole("button", { name: "Older chat" })).toBeDefined();
    expect(callsTo(fetchMock, "DELETE", url(older.id))).toHaveLength(0);
  });

  it.each([
    ["rename", "PATCH", "Couldn't rename that chat."],
    ["delete", "DELETE", "Couldn't delete that chat."],
  ])("a failed %s keeps the chat and says so", async (action, method, message) => {
    await renderNav({
      [`${method} ${url(older.id)}`]: () => problem(500, "Internal Server Error"),
    });
    options("Older chat");
    if (action === "rename") {
      fireEvent.click(screen.getByRole("menuitem", { name: "Rename" }));
      const field = screen.getByRole("textbox", { name: "Chat name" });
      fireEvent.change(field, { target: { value: "New name" } });
      fireEvent.submit((field as HTMLInputElement).form!);
    } else {
      fireEvent.click(screen.getByRole("menuitem", { name: "Delete" }));
      fireEvent.click(within(screen.getByRole("alertdialog", { name: "Delete chat?" })).getByRole("button", { name: "Delete" }));
    }
    expect((await screen.findByRole("alert")).textContent).toBe(message);
    expect(screen.getByRole("button", { name: "Older chat" })).toBeDefined();
  });
});
