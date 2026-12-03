import { useEffect, useRef, useState, type FormEvent } from "react";
import { TurnRequest, type CoachAgent, type CoachMessage, type Proposal } from "@pgt/contracts";
import { Button } from "../components/Button";
import { ProposalView, isShownProposal as isShown } from "../components/ProposalView";
import { ApiError, approveProposal, notifyTasksChanged, getCoach, rejectProposal, sendCoachTurn } from "../lib/api";
import { ErrorPlayground } from "../game/ErrorPlayground";
import "../interview/practice.css";

const GENERIC_FAILURE = "Something went wrong. Try again.";

const failureMessage = (failure: unknown) => {
  if (failure instanceof ApiError && failure.status === 429) return "Daily AI limit reached. Try again tomorrow.";
  if (failure instanceof ApiError && failure.status === 503) return "AI is not configured yet.";
  return GENERIC_FAILURE;
};

const mergeProposals = (current: Proposal[], incoming: Proposal[]) => {
  const known = new Set(current.map((proposal) => proposal.id));
  return [...current, ...incoming.filter((proposal) => !known.has(proposal.id))];
};

export const CoachCard = ({ agent }: { agent: CoachAgent }) => {
  const [messages, setMessages] = useState<CoachMessage[]>([]);
  const [proposals, setProposals] = useState<Proposal[]>([]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const form = useRef<HTMLFormElement>(null);

  useEffect(() => {
    let live = true;
    getCoach(agent).then(
      (thread) => {
        if (!live) return;
        setMessages(thread.messages);
        setProposals(thread.proposals);
      },
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, [agent]);

  const run = async (action: () => Promise<void>) => {
    setError("");
    setBusy(true);
    try {
      await action();
    } catch (failure) {
      setError(failureMessage(failure));
    } finally {
      setBusy(false);
    }
  };

  const send = (event: FormEvent) => {
    event.preventDefault();
    const parsed = TurnRequest.safeParse({ message: draft });
    if (!parsed.success) return;
    const asked: CoachMessage = { id: crypto.randomUUID(), agent, role: "user", text: parsed.data.message, createdAt: new Date() };
    void run(async () => {
      const turn = await sendCoachTurn(agent, parsed.data.message);
      setMessages((current) => [...current, asked, turn.reply]);
      setProposals((current) => mergeProposals(current, turn.proposals));
      setDraft("");
    });
  };

  const decide = (proposal: Proposal, approve: boolean) =>
    run(async () => {
      const updated = await (approve ? approveProposal(proposal.id) : rejectProposal(proposal.id));
      if (approve) notifyTasksChanged();
      setProposals((current) => current.map((candidate) => (candidate.id === updated.id ? updated : candidate)));
    });

  return (
    <div className="stack-lg">
      {error && <ErrorPlayground message={error} onRetry={() => form.current?.requestSubmit()} />}
      <ul aria-label="Conversation" className="practice-thread">
        {messages.map((message) => (
          <li key={message.id} data-role={message.role} className="practice-message t-body">
            {message.text}
          </li>
        ))}
      </ul>
      {proposals.filter(isShown).map((proposal) => (
        <ProposalView key={proposal.id} proposal={proposal} busy={busy} onDecide={(approve) => void decide(proposal, approve)} />
      ))}
      <form ref={form} aria-label="Send message" onSubmit={send} noValidate className="stack-lg">
        <div className="field">
          <label htmlFor={`coach-${agent}`} className="field-label t-footnote">
            Message
          </label>
          <textarea id={`coach-${agent}`} value={draft} onChange={(event) => setDraft(event.target.value)} className="field-control practice-composer" />
        </div>
        <Button type="submit" disabled={busy}>
          Send
        </Button>
      </form>
    </div>
  );
};
