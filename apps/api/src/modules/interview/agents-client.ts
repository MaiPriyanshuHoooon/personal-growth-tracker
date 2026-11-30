import { z } from "zod";

export class AgentsUnavailableError extends Error {}

export class AgentsCapError extends Error {}

export class AgentsNotConfiguredError extends Error {}

export type HistoryItem = { role: "user" | "model"; text: string };

type TurnInput = { agentId: string; userId: string; sessionId: string; history: HistoryItem[]; message: string };

type TurnResult = { text: string; proposals: unknown[]; usage: { tokensIn: number; tokensOut: number; model: string } };

export type AgentsClient = { turn: (input: TurnInput) => Promise<TurnResult> };

type Fetch = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;

const DEFAULT_TIMEOUT_MS = 10_000;

const AgentReply = z.object({
  text: z.string(),
  proposals: z.array(z.unknown()),
  usage: z.object({ tokens_in: z.number().int().min(0), tokens_out: z.number().int().min(0), model: z.string() }),
});

export const createHttpAgentsClient = ({
  url,
  token,
  fetch,
  timeoutMs = DEFAULT_TIMEOUT_MS,
}: {
  url: string;
  token: string;
  fetch: Fetch;
  timeoutMs?: number;
}): AgentsClient => ({
  async turn({ agentId, userId, sessionId, history, message }) {
    let response: Response;
    try {
      response = await fetch(`${url}/internal/agents/${agentId}/turn`, {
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
    const parsed = AgentReply.safeParse(await response.json().catch(() => undefined));
    if (!parsed.success) throw new AgentsUnavailableError("agents returned an invalid body");
    const { text, proposals, usage } = parsed.data;
    return { text, proposals, usage: { tokensIn: usage.tokens_in, tokensOut: usage.tokens_out, model: usage.model } };
  },
});
