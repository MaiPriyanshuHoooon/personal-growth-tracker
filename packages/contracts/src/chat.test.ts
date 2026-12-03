import { describe, expect, it } from "vitest";
import { ChatMessage, ChatSend, ChatThread, Conversation, ConversationCreate, ConversationUpdate } from "./index";

type Row = [label: string, input: unknown, ok: boolean];

const CONVERSATION_ID = "efefefef-efef-4fef-8fef-efefefefefef";
const MESSAGE_ID = "dededede-dede-4ede-8ede-dededededede";
const AT = "2026-11-30T04:00:00.000Z";

const conversation = { id: CONVERSATION_ID, title: "New chat", useMyData: false, createdAt: AT, updatedAt: AT };
const message = { id: MESSAGE_ID, role: "model", text: "**Hi**", createdAt: AT };

describe("ConversationCreate", () => {
  it.each<Row>([
    ["empty object", {}, true],
    ["a title", { title: "Rust plans" }, true],
    ["120-char title", { title: "a".repeat(120) }, true],
    ["empty title", { title: "" }, false],
    ["whitespace title", { title: "   " }, false],
    ["121-char title", { title: "a".repeat(121) }, false],
    ["numeric title", { title: 5 }, false],
    ["use my data on", { useMyData: true }, true],
    ["use my data as text", { useMyData: "yes" }, false],
  ])("%s -> valid %s", (_label, input, ok) => {
    expect(ConversationCreate.safeParse(input).success).toBe(ok);
  });

  it("trims the title", () => {
    expect(ConversationCreate.parse({ title: "  Rust  " })).toEqual({ title: "Rust" });
  });
});

describe("ConversationUpdate", () => {
  it.each<Row>([
    ["title only", { title: "Renamed" }, true],
    ["useMyData only", { useMyData: true }, true],
    ["both", { title: "Renamed", useMyData: false }, true],
    ["empty title", { title: " " }, false],
    ["useMyData as a string", { useMyData: "yes" }, false],
  ])("%s -> valid %s", (_label, input, ok) => {
    expect(ConversationUpdate.safeParse(input).success).toBe(ok);
  });
});

describe("ChatSend", () => {
  it.each<Row>([
    ["text", { text: "Hi" }, true],
    ["4000 chars", { text: "a".repeat(4000) }, true],
    ["empty", { text: "" }, false],
    ["whitespace", { text: "   " }, false],
    ["4001 chars", { text: "a".repeat(4001) }, false],
    ["missing text", {}, false],
  ])("%s -> valid %s", (_label, input, ok) => {
    expect(ChatSend.safeParse(input).success).toBe(ok);
  });

  it("trims the text", () => {
    expect(ChatSend.parse({ text: "  Hi \n" })).toEqual({ text: "Hi" });
  });
});

describe("Conversation, ChatMessage and ChatThread", () => {
  it.each<[label: string, input: unknown, ok: boolean, schema: typeof Conversation | typeof ChatMessage | typeof ChatThread]>([
    ["Conversation", conversation, true, Conversation],
    ["Conversation with useMyData on", { ...conversation, useMyData: true }, true, Conversation],
    ["Conversation with a bad id", { ...conversation, id: "x" }, false, Conversation],
    ["Conversation missing useMyData", { ...conversation, useMyData: undefined }, false, Conversation],
    ["ChatMessage model", message, true, ChatMessage],
    ["ChatMessage user", { ...message, role: "user" }, true, ChatMessage],
    ["ChatMessage system role", { ...message, role: "system" }, false, ChatMessage],
    ["ChatThread", { conversation, messages: [message] }, true, ChatThread],
    ["ChatThread without conversation", { messages: [] }, false, ChatThread],
    [
      "ChatThread with a roadmap proposal",
      {
        conversation,
        messages: [message],
        proposals: [
          {
            id: MESSAGE_ID,
            sourceSessionId: null,
            agent: "chat",
            kind: "roadmap",
            payload: { summary: "Add a week", ops: [{ op: "add_week", topics: "Graphs" }] },
            status: "pending",
            createdAt: AT,
            decidedAt: null,
          },
        ],
      },
      true,
      ChatThread,
    ],
  ])("%s -> valid %s", (_label, input, ok, schema) => {
    expect(schema.safeParse(input).success).toBe(ok);
  });

  it("coerces dates", () => {
    expect(ChatThread.parse({ conversation, messages: [message] }).messages[0]!.createdAt).toBeInstanceOf(Date);
  });
});
