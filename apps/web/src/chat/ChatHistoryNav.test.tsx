import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createConversation } from "../lib/api";
import { ChatHistoryNav, notifyConversationsChanged } from "./ChatHistoryNav";
import { callsTo, conversationJson, json, stubFetch } from "../lib/fetch-stub.fixture";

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
    expect(screen.getAllByRole("button").map((button) => button.textContent)).toEqual(["New chat", "Newer chat", "Older chat"]);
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
