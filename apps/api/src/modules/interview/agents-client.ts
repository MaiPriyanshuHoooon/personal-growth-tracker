import { z } from "zod";

export class AgentsUnavailableError extends Error {}

export class AgentsCapError extends Error {}

export class AgentsNotConfiguredError extends Error {}

export type HistoryItem = { role: "user" | "model"; text: string };

type TurnInput = { agentId: string; userId: string; sessionId: string; history: HistoryItem[]; message: string };

type TurnResult = { text: string; proposals: unknown[]; usage: { tokensIn: number; tokensOut: number; model: string } };

export type StreamEvent = { type: "delta"; text: string } | ({ type: "done" } & TurnResult);

export type AgentsClient = {
  turn: (input: TurnInput) => Promise<TurnResult>;
  stream?: (input: TurnInput) => AsyncGenerator<StreamEvent>;
};

type Fetch = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;

export const AGENTS_TIMEOUT_MS = 50_000;

const Usage = z.object({ tokens_in: z.number().int().min(0), tokens_out: z.number().int().min(0), model: z.string() });

const AgentReply = z.object({
  text: z.string(),
  proposals: z.array(z.unknown()),
  usage: Usage,
});

const StreamLine = z.discriminatedUnion("type", [
  z.object({ type: z.literal("delta"), text: z.string() }),
  z.object({ type: z.literal("done"), text: z.string(), proposals: z.array(z.unknown()), usage: Usage }),
]);

const parseStreamLine = (line: string): StreamEvent => {
  let raw: unknown;
  try {
    raw = JSON.parse(line);
  } catch {
    throw new AgentsUnavailableError("agents returned an invalid stream");
  }
  const parsed = StreamLine.safeParse(raw);
  if (!parsed.success) throw new AgentsUnavailableError("agents returned an invalid stream");
  if (parsed.data.type === "delta") return parsed.data;
  const { text, proposals, usage } = parsed.data;
  return { type: "done", text, proposals, usage: { tokensIn: usage.tokens_in, tokensOut: usage.tokens_out, model: usage.model } };
};

export const createHttpAgentsClient = ({
  url,
  token,
  fetch,
  timeoutMs = AGENTS_TIMEOUT_MS,
}: {
  url: string;
  token: string;
  fetch: Fetch;
  timeoutMs?: number;
}): Required<AgentsClient> => {
  const post = async (path: string, { agentId, userId, sessionId, history, message }: TurnInput) => {
    let response: Response;
    try {
      response = await fetch(`${url}/internal/agents/${agentId}/${path}`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-internal-token": token },
        body: JSON.stringify({ user_id: userId, session_id: sessionId, message, history }),
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch {
      throw new AgentsUnavailableError("agents request failed");
    }
    if (response.status === 429) throw new AgentsCapError("agents daily cap reached");
    if (!response.ok) throw new AgentsUnavailableError(`agents responded ${response.status}`);
    return response;
  };

  return {
    async turn(input) {
      const response = await post("turn", input);
      const parsed = AgentReply.safeParse(await response.json().catch(() => undefined));
      if (!parsed.success) throw new AgentsUnavailableError("agents returned an invalid body");
      const { text, proposals, usage } = parsed.data;
      return { text, proposals, usage: { tokensIn: usage.tokens_in, tokensOut: usage.tokens_out, model: usage.model } };
    },

    async *stream(input) {
      const response = await post("stream", input);
      if (!response.body) throw new AgentsUnavailableError("agents returned an empty stream");
      const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
      let buffer = "";
      let finished = false;
      const pending: string[] = [];
      for (;;) {
        let chunk: ReadableStreamReadResult<string>;
        try {
          chunk = await reader.read();
        } catch {
          throw new AgentsUnavailableError("agents stream failed");
        }
        if (chunk.done) pending.push(buffer);
        else {
          buffer += chunk.value;
          const lines = buffer.split("\n");
          buffer = lines.pop() ?? "";
          pending.push(...lines);
        }
        for (const line of pending.splice(0)) {
          if (!line.trim()) continue;
          const event = parseStreamLine(line);
          yield event;
          if (event.type === "done") finished = true;
        }
        if (chunk.done) break;
      }
      if (!finished) throw new AgentsUnavailableError("agents stream ended without done");
    },
  };
};
