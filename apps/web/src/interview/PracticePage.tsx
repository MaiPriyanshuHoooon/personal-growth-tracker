import { useEffect, useState, type FormEvent } from "react";
import { InterviewCreate, ROUND_TYPES, TurnRequest, type InterviewDetail, type MockMessage, type MockSession, type Proposal, type Scorecard } from "@pgt/contracts";
import { Button } from "../components/Button";
import { GlassCard } from "../components/GlassCard";
import { TextField } from "../components/TextField";
import { ApiError, approveProposal, askHint, notifyTasksChanged, finishInterview, getInterview, listInterviews, rejectProposal, sendTurn, startInterview } from "../lib/api";
import "./practice.css";

const GENERIC_FAILURE = "Something went wrong. Try again.";

const ROUND_LABELS: Record<(typeof ROUND_TYPES)[number], string> = {
  concept: "Concept",
  dsa: "DSA",
  system_design: "System design",
  ai: "AI",
  behavioural: "Behavioural",
  full_loop: "Full loop",
};

const CRITERIA: [keyof Scorecard["criteria"], string][] = [
  ["correctness", "Correctness"],
  ["problem_solving", "Problem solving"],
  ["communication", "Communication"],
  ["depth", "Depth"],
  ["hint_handling", "Hint handling"],
];

const SIGNAL_LABELS: Record<Scorecard["signal"], string> = { pass: "Pass", borderline: "Borderline", fail: "Fail" };

const failureMessage = (failure: unknown) => {
  if (failure instanceof ApiError && failure.status === 429) return "Daily AI limit reached. Try again tomorrow.";
  if (failure instanceof ApiError && failure.status === 503) return "AI is not configured yet.";
  return GENERIC_FAILURE;
};

const dateFormat = new Intl.DateTimeFormat("en-IN", { timeZone: "UTC", day: "numeric", month: "short" });

const countLabel = (count: number) => `Add ${count} ${count === 1 ? "card" : "cards"}`;

const ScorecardView = ({ scorecard }: { scorecard: Scorecard }) => (
  <GlassCard className="stack-lg" label="Scorecard">
    <h2 className="t-headline">Scorecard</h2>
    <span className="practice-signal t-callout" data-signal={scorecard.signal}>
      {SIGNAL_LABELS[scorecard.signal]}
    </span>
    <ul className="practice-criteria">
      {CRITERIA.map(([key, label]) => {
        const { score, evidence } = scorecard.criteria[key];
        return (
          <li key={key} className="practice-criterion">
            <div className="practice-criterion-head">
              <span className="t-callout">{label}</span>
              <span className="t-callout num">{score} / 5</span>
            </div>
            <div className="practice-bar" aria-hidden="true">
              <div className="practice-bar-fill" style={{ transform: `scaleX(${score / 5})` }} />
            </div>
            <p className="t-subhead c-2">{evidence}</p>
          </li>
        );
      })}
    </ul>
    <ul className="revise-list">
      {scorecard.gaps.map((gap) => (
        <li key={gap.topic} className="revise-item">
          <span className="t-callout">{gap.topic}</span>
          <span className="t-subhead c-2">{gap.relearn}</span>
        </li>
      ))}
    </ul>
  </GlassCard>
);

const ProposalCard = ({ proposal, busy, onDecide }: { proposal: Proposal; busy: boolean; onDecide: (approve: boolean) => void }) => {
  if (proposal.kind === "plan") return null;
  const pending = proposal.status === "pending";
  const title =
    proposal.kind === "cards"
      ? pending
        ? countLabel(proposal.payload.cards.length)
        : proposal.status === "approved"
          ? `Added ${proposal.payload.cards.length} ${proposal.payload.cards.length === 1 ? "card" : "cards"}`
          : "Cards dismissed"
      : pending
        ? "Save scorecard"
        : proposal.status === "approved"
          ? "Scorecard saved"
          : "Scorecard dismissed";
  return (
    <div className="practice-proposal">
      <span className="t-headline">{title}</span>
      {proposal.kind === "cards" && pending && (
        <ul className="practice-proposal-cards">
          {proposal.payload.cards.map((card) => (
            <li key={card.front} className="revise-item">
              <span className="t-callout">{card.front}</span>
              <span className="t-subhead c-2">{card.back}</span>
            </li>
          ))}
        </ul>
      )}
      {pending && (
        <div className="revise-actions">
          <Button disabled={busy} onClick={() => onDecide(true)}>
            Approve
          </Button>
          <Button disabled={busy} onClick={() => onDecide(false)}>
            Dismiss
          </Button>
        </div>
      )}
    </div>
  );
};

const mergeProposals = (current: Proposal[], incoming: Proposal[]) => {
  const known = new Set(current.map((proposal) => proposal.id));
  return [...current, ...incoming.filter((proposal) => !known.has(proposal.id))];
};

const scorecardOf = (session: MockSession, proposals: Proposal[]) => {
  const approved = proposals.find((proposal) => proposal.kind === "scorecard" && proposal.status === "approved");
  if (approved && approved.kind === "scorecard") return approved.payload.scorecard;
  return session.scorecard;
};

const StartForm = ({ onStarted, onFailed, onRejected }: { onStarted: (detail: InterviewDetail) => void; onFailed: (failure: unknown) => void; onRejected: () => void }) => {
  const [roundType, setRoundType] = useState<(typeof ROUND_TYPES)[number]>("dsa");
  const [week, setWeek] = useState("1");
  const [invalid, setInvalid] = useState(false);
  const [starting, setStarting] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const parsed = InterviewCreate.safeParse({ roundType, week: week.trim() === "" ? Number.NaN : Number(week) });
    if (!parsed.success) {
      setInvalid(true);
      onRejected();
      return;
    }
    setInvalid(false);
    setStarting(true);
    try {
      onStarted(await startInterview(parsed.data));
    } catch (failure) {
      onFailed(failure);
    } finally {
      setStarting(false);
    }
  };

  return (
    <form aria-label="Start mock" onSubmit={submit} noValidate className="stack-lg">
      <h2 className="t-headline">Practice</h2>
      <div className="field">
        <label htmlFor="practice-round" className="field-label t-footnote">
          Round
        </label>
        <select id="practice-round" value={roundType} onChange={(event) => setRoundType(event.target.value as (typeof ROUND_TYPES)[number])} className="field-control">
          {ROUND_TYPES.map((value) => (
            <option key={value} value={value}>
              {ROUND_LABELS[value]}
            </option>
          ))}
        </select>
      </div>
      <TextField
        label="Week"
        type="number"
        inputMode="numeric"
        min={1}
        max={34}
        value={week}
        onChange={(event) => setWeek(event.target.value)}
        error={invalid ? "Pick a whole week from 1 to 34." : ""}
      />
      <Button type="submit" disabled={starting} className="btn-block">
        Start mock
      </Button>
    </form>
  );
};

export const PracticePage = () => {
  const [recent, setRecent] = useState<MockSession[]>([]);
  const [detail, setDetail] = useState<InterviewDetail | null>(null);
  const [messages, setMessages] = useState<MockMessage[]>([]);
  const [proposals, setProposals] = useState<Proposal[]>([]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let live = true;
    listInterviews().then(
      (sessions) => live && setRecent(sessions),
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, []);

  const open = (next: InterviewDetail) => {
    setError("");
    setDetail(next);
    setMessages(next.messages);
    setProposals(next.proposals);
    setDraft("");
  };

  const resume = (id: string) => {
    setError("");
    getInterview(id).then(open, () => setError("Couldn't open that mock. Try again."));
  };

  const fail = (failure: unknown) => setError(failureMessage(failure));

  const session = detail?.session;

  const takeReply = (reply: { reply: MockMessage; proposals: Proposal[] }, asked?: MockMessage) => {
    setMessages((current) => [...current, ...(asked ? [asked] : []), reply.reply]);
    setProposals((current) => mergeProposals(current, reply.proposals));
  };

  const run = async (action: () => Promise<void>) => {
    setError("");
    setBusy(true);
    try {
      await action();
    } catch (failure) {
      fail(failure);
    } finally {
      setBusy(false);
    }
  };

  const send = (event: FormEvent) => {
    event.preventDefault();
    if (!session) return;
    const parsed = TurnRequest.safeParse({ message: draft });
    if (!parsed.success) return;
    const asked: MockMessage = { id: crypto.randomUUID(), sessionId: session.id, role: "user", text: parsed.data.message, createdAt: new Date() };
    void run(async () => {
      const reply = await sendTurn(session.id, parsed.data.message);
      takeReply(reply, asked);
      setDraft("");
    });
  };

  const hint = () => {
    if (session) void run(async () => takeReply(await askHint(session.id)));
  };

  const finish = () => {
    if (session) void run(async () => takeReply(await finishInterview(session.id)));
  };

  const decide = (proposal: Proposal, approve: boolean) =>
    run(async () => {
      const updated = await (approve ? approveProposal(proposal.id) : rejectProposal(proposal.id));
      if (approve) notifyTasksChanged();
      setProposals((current) => current.map((candidate) => (candidate.id === updated.id ? updated : candidate)));
    });

  const scorecard = session ? scorecardOf(session, proposals) : null;

  return (
    <>
      {error && (
        <p role="alert" className="field-error t-subhead">
          {error}
        </p>
      )}
      <GlassCard>
        <StartForm onStarted={open} onFailed={fail} onRejected={() => setError("")} />
      </GlassCard>

      {recent.length > 0 && (
        <GlassCard className="stack-lg" label="Recent mocks">
          <h2 className="t-headline">Recent mocks</h2>
          <ul className="revise-list">
            {recent.map((past) => (
              <li key={past.id} className="revise-item revise-item-head">
                <span className="t-callout">
                  {ROUND_LABELS[past.roundType]} · week {past.week} · {dateFormat.format(past.createdAt)}
                </span>
                <Button onClick={() => resume(past.id)}>Open</Button>
              </li>
            ))}
          </ul>
        </GlassCard>
      )}

      {session && (
        <GlassCard className="stack-lg" label="Mock interview">
          <h2 className="t-headline">
            {ROUND_LABELS[session.roundType]} · week {session.week}
          </h2>
          <ul aria-label="Conversation" className="practice-thread">
            {messages.map((message) => (
              <li key={message.id} data-role={message.role} className="practice-message t-body">
                {message.text}
              </li>
            ))}
          </ul>
          {proposals.map((proposal) => (
            <ProposalCard key={proposal.id} proposal={proposal} busy={busy} onDecide={(approve) => decide(proposal, approve)} />
          ))}
          <form aria-label="Answer" onSubmit={send} noValidate className="stack-lg">
            <div className="field">
              <label htmlFor="practice-answer" className="field-label t-footnote">
                Your answer
              </label>
              <textarea id="practice-answer" value={draft} onChange={(event) => setDraft(event.target.value)} className="field-control practice-composer" />
            </div>
            <div className="revise-actions">
              <Button type="submit" disabled={busy}>
                Send
              </Button>
              <Button disabled={busy} onClick={hint}>
                Hint
              </Button>
              <Button disabled={busy} onClick={finish}>
                Finish
              </Button>
            </div>
          </form>
        </GlassCard>
      )}

      {scorecard && <ScorecardView scorecard={scorecard} />}
    </>
  );
};
