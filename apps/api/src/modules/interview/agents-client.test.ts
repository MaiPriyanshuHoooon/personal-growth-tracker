import { describe, expect, it, vi } from "vitest";
import { AgentsCapError, AgentsUnavailableError, createHttpAgentsClient } from "./index.js";

const URL_BASE = "http://agents.internal";
const TOKEN = "test-internal-token";

const turnInput = {
  agentId: "interviewer",
  userId: "user-1",
  sessionId: "44444444-4444-4444-8444-444444444444",
  message: "Use BFS",
  history: [
    { role: "model" as const, text: "Explain BFS." },
    { role: "user" as const, text: "Layer by layer" },
  ],
};

const rawProposal = { kind: "proposal", status: "pending", tool: "propose_cards", user_id: "user-1", payload: { cards: [{ front: "Q", back: "A" }] } };

const agentReply = {
  text: "Good. Next question.",
  proposals: [rawProposal],
  refused_tools: [],
  usage: { tokens_in: 120, tokens_out: 45, model: "gemini-2.5-flash" },
};

const jsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

const clientWith = (reply: () => Promise<Response>, extra: Record<string, unknown> = {}) => {
  const fetch = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>(() => reply());
  const client = createHttpAgentsClient({ url: URL_BASE, token: TOKEN, fetch, ...extra });
  return { client, fetch };
};

const sentRequest = (fetch: ReturnType<typeof clientWith>["fetch"]) => {
  const [input, init = {}] = fetch.mock.calls[0]!;
  return {
    url: String(input),
    method: (init.method ?? "GET").toUpperCase(),
    headers: new Headers(init.headers),
    body: JSON.parse(String(init.body)) as unknown,
    signal: init.signal,
  };
};

describe("createHttpAgentsClient: request", () => {
  it("posts JSON to the agent turn endpoint with the internal token", async () => {
    const { client, fetch } = clientWith(async () => jsonResponse(agentReply));
    await client.turn(turnInput);
    expect(fetch).toHaveBeenCalledTimes(1);
    const request = sentRequest(fetch);
    expect(request.url).toBe(`${URL_BASE}/internal/agents/interviewer/turn`);
    expect(request.method).toBe("POST");
    expect(request.headers.get("x-internal-token")).toBe(TOKEN);
    expect(request.headers.get("content-type")).toMatch(/^application\/json/);
    expect(request.signal).toBeInstanceOf(AbortSignal);
  });

  it("sends a snake_case body the Python service expects", async () => {
    const { client, fetch } = clientWith(async () => jsonResponse(agentReply));
    await client.turn(turnInput);
    expect(sentRequest(fetch).body).toEqual({
      user_id: "user-1",
      session_id: turnInput.sessionId,
      message: "Use BFS",
      history: turnInput.history,
    });
  });

  it("sends an empty history as an empty array", async () => {
    const { client, fetch } = clientWith(async () => jsonResponse(agentReply));
    await client.turn({ ...turnInput, history: [] });
    expect(sentRequest(fetch).body).toMatchObject({ history: [] });
  });

  it.each([
    ["interviewer", `${URL_BASE}/internal/agents/interviewer/turn`],
    ["planner", `${URL_BASE}/internal/agents/planner/turn`],
  ])("routes agent %s to %s", async (agentId, url) => {
    const { client, fetch } = clientWith(async () => jsonResponse(agentReply));
    await client.turn({ ...turnInput, agentId });
    expect(sentRequest(fetch).url).toBe(url);
  });

  it("never puts the token in the body", async () => {
    const { client, fetch } = clientWith(async () => jsonResponse(agentReply));
    await client.turn(turnInput);
    expect(JSON.stringify(sentRequest(fetch).body)).not.toContain(TOKEN);
  });
});

describe("createHttpAgentsClient: response", () => {
  it("maps text, proposals and usage to camelCase", async () => {
    const { client } = clientWith(async () => jsonResponse(agentReply));
    await expect(client.turn(turnInput)).resolves.toEqual({
      text: "Good. Next question.",
      proposals: [rawProposal],
      usage: { tokensIn: 120, tokensOut: 45, model: "gemini-2.5-flash" },
    });
  });

  it("returns no proposals when the agent proposes nothing", async () => {
    const { client } = clientWith(async () => jsonResponse({ ...agentReply, proposals: [] }));
    expect((await client.turn(turnInput)).proposals).toEqual([]);
  });

  it.each([
    ["400", () => jsonResponse({ detail: "bad" }, 400)],
    ["401 wrong token", () => jsonResponse({ detail: "unauthorized" }, 401)],
    ["404 unknown agent", () => jsonResponse({ detail: "unknown agent" }, 404)],
    ["500", () => jsonResponse({ detail: "boom" }, 500)],
    ["503", () => new Response("upstream down", { status: 503 })],
    ["200 with a non-JSON body", () => new Response("<html>", { status: 200 })],
    ["200 missing text", () => jsonResponse({ proposals: [], usage: agentReply.usage })],
    ["200 missing usage", () => jsonResponse({ text: "hi", proposals: [] })],
    ["200 with negative tokens", () => jsonResponse({ ...agentReply, usage: { ...agentReply.usage, tokens_in: -1 } })],
  ])("%s throws AgentsUnavailableError", async (_label, reply) => {
    const { client } = clientWith(async () => reply());
    await expect(client.turn(turnInput)).rejects.toBeInstanceOf(AgentsUnavailableError);
  });

  it("429 throws AgentsCapError", async () => {
    const { client } = clientWith(async () => jsonResponse({ detail: "daily AI cap reached" }, 429));
    const error = await client.turn(turnInput).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(AgentsCapError);
    expect(error).not.toBeInstanceOf(AgentsUnavailableError);
  });

  it("a network failure throws AgentsUnavailableError", async () => {
    const { client } = clientWith(() => Promise.reject(new TypeError("fetch failed")));
    await expect(client.turn(turnInput)).rejects.toBeInstanceOf(AgentsUnavailableError);
  });

  it("a request slower than the timeout is aborted and throws AgentsUnavailableError", async () => {
    const fetch = vi.fn(
      (_input: RequestInfo | URL, init?: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => reject(init.signal?.reason ?? new Error("aborted")));
        }),
    );
    const client = createHttpAgentsClient({ url: URL_BASE, token: TOKEN, fetch, timeoutMs: 20 });
    await expect(client.turn(turnInput)).rejects.toBeInstanceOf(AgentsUnavailableError);
  });

  it("error messages never leak the token", async () => {
    const { client } = clientWith(async () => jsonResponse({ detail: "boom" }, 500));
    const error = (await client.turn(turnInput).catch((e: unknown) => e)) as Error;
    expect(error.message).not.toContain(TOKEN);
  });
});
