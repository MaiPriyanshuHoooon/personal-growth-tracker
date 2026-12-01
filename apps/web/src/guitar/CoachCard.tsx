import { useEffect, useState, type FormEvent } from "react";
import { APPLICATION_STAGES, TurnRequest, type CoachAgent, type CoachMessage, type Proposal } from "@pgt/contracts";
import { Button } from "../components/Button";
import { ApiError, approveProposal, notifyTasksChanged, getCoach, rejectProposal, sendCoachTurn } from "../lib/api";
import "../interview/practice.css";

const GENERIC_FAILURE = "Something went wrong. Try again.";

type Shown = Exclude<Proposal, { kind: "scorecard" }>;

const STAGE_LABELS: Record<(typeof APPLICATION_STAGES)[number], string> = {
  wishlist: "Wishlist",
  applied: "Applied",
  screen: "Screen",
  interview: "Interview",
  offer: "Offer",
  rejected: "Rejected",
};

const failureMessage = (failure: unknown) => {
  if (failure instanceof ApiError && failure.status === 429) return "Daily AI limit reached. Try again tomorrow.";
  if (failure instanceof ApiError && failure.status === 503) return "AI is not configured yet.";
  return GENERIC_FAILURE;
};

const mergeProposals = (current: Proposal[], incoming: Proposal[]) => {
  const known = new Set(current.map((proposal) => proposal.id));
  return [...current, ...incoming.filter((proposal) => !known.has(proposal.id))];
};

const isShown = (proposal: Proposal): proposal is Shown => proposal.kind !== "scorecard";

const capitalised = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

const ProposalBody = ({ proposal }: { proposal: Shown }) => {
  switch (proposal.kind) {
    case "plan":
      return (
        <>
          {proposal.payload.weeks.map((week) => (
            <div key={week.week} className="grid-tight">
              <h4 className="t-callout">Week {week.week}</h4>
              <ul className="practice-proposal-cards">
                {week.days.map((day) => (
                  <li key={`${week.week}-${day.offset}`} className="revise-item-head">
                    <span className="t-subhead">{day.title}</span>
                    <span className="t-subhead c-2 num">{day.minutes} min</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </>
      );
    case "reschedule":
      return (
        <ul className="practice-proposal-cards">
          {proposal.payload.moves.map((move) => (
            <li key={`${move.taskId}-${move.date}`} className="revise-item-head">
              <span className="t-subhead c-2">Move a task to</span>
              <span className="t-subhead num">{move.date}</span>
            </li>
          ))}
        </ul>
      );
    case "track":
      return (
        <div className="grid-tight">
          <h4 className="t-callout">{proposal.payload.name}</h4>
          <p className="t-subhead c-2">{proposal.payload.template}</p>
          <ul className="practice-proposal-cards">
            {proposal.payload.metrics.map((metric) => (
              <li key={metric.label} className="revise-item-head">
                <span className="t-subhead">{metric.label}</span>
                <span className="t-subhead c-2">{metric.type}</span>
              </li>
            ))}
          </ul>
        </div>
      );
    case "cards":
      return (
        <ul className="practice-proposal-cards">
          {proposal.payload.cards.map((card) => (
            <li key={`${card.front}-${card.back}`} className="grid-tight">
              <span className="t-subhead">{card.front}</span>
              <span className="t-subhead c-2">{card.back}</span>
            </li>
          ))}
        </ul>
      );
    case "application":
      return (
        <div className="grid-tight">
          <h4 className="t-callout">{proposal.payload.company}</h4>
          <p className="t-subhead c-2">{proposal.payload.role}</p>
          <p className="t-subhead">{STAGE_LABELS[proposal.payload.stage]}</p>
        </div>
      );
  }
};

const ProposalView = ({ proposal, busy, onDecide }: { proposal: Shown; busy: boolean; onDecide: (approve: boolean) => void }) => (
  <section aria-label={`Proposed ${proposal.kind}`} className="practice-proposal">
    <ProposalBody proposal={proposal} />
    {proposal.status === "pending" ? (
      <div className="revise-actions">
        <Button disabled={busy} onClick={() => onDecide(true)}>
          Approve {proposal.kind}
        </Button>
        <Button disabled={busy} onClick={() => onDecide(false)}>
          Dismiss
        </Button>
      </div>
    ) : (
      <span className="t-headline">
        {capitalised(proposal.kind)} {proposal.status === "approved" ? "approved" : "dismissed"}
      </span>
    )}
  </section>
);

export const CoachCard = ({ agent }: { agent: CoachAgent }) => {
  const [messages, setMessages] = useState<CoachMessage[]>([]);
  const [proposals, setProposals] = useState<Proposal[]>([]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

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
      {error && (
        <p role="alert" className="field-error t-subhead">
          {error}
        </p>
      )}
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
      <form aria-label="Send message" onSubmit={send} noValidate className="stack-lg">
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
