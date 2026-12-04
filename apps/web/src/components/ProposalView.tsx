import { APPLICATION_STAGES, type Proposal, type RoadmapOp } from "@pgt/contracts";
import { Button } from "./Button";
import { appliedRoute } from "./appliedRoute";

export { appliedRoute };
import "../interview/practice.css";

export type ShownProposal = Exclude<Proposal, { kind: "scorecard" }>;
type Shown = ShownProposal;

export const isShownProposal = (proposal: Proposal): proposal is Shown => proposal.kind !== "scorecard";

const phaseFields = (op: { name?: string | undefined; targets?: string | undefined; checkpoint?: string | undefined }) =>
  [op.name && `name "${op.name}"`, op.targets && `targets "${op.targets}"`, op.checkpoint && `checkpoint "${op.checkpoint}"`].filter(Boolean).join(", ");

export const describeRoadmapOp = (op: RoadmapOp) => {
  switch (op.op) {
    case "rename_plan":
      return `Rename the roadmap to "${op.name}"`;
    case "set_start_date":
      return `Start the roadmap on ${op.startDate}`;
    case "update_phase":
      return `Phase ${op.phase}: set ${phaseFields(op)}`;
    case "add_phase":
      return `Add phase "${op.name}"`;
    case "delete_phase":
      return `Delete phase ${op.phase} with its weeks and tasks`;
    case "add_week":
      return `Add a week${op.phase ? ` to phase ${op.phase}` : ""}: ${op.topics}`;
    case "update_week":
      return `Week ${op.week}: ${op.topics}`;
    case "delete_week":
      return `Delete week ${op.week} and its tasks`;
  }
};

const STAGE_LABELS: Record<(typeof APPLICATION_STAGES)[number], string> = {
  wishlist: "Wishlist",
  applied: "Applied",
  screen: "Screen",
  interview: "Interview",
  offer: "Offer",
  rejected: "Rejected",
};

const capitalised = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

export const ProposalBody = ({ proposal }: { proposal: Shown }) => {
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
    case "roadmap":
      return (
        <div className="grid-tight">
          <h4 className="t-callout">{proposal.payload.summary}</h4>
          <ul className="practice-proposal-cards">
            {proposal.payload.ops.map((op, index) => (
              <li key={`${op.op}-${index}`} className="t-subhead">
                {describeRoadmapOp(op)}
              </li>
            ))}
          </ul>
        </div>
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

type Phase = "idle" | "applying" | "opening";

export const ProposalView = ({ proposal, busy, phase = "idle", onDecide }: { proposal: Shown; busy: boolean; phase?: Phase; onDecide: (approve: boolean) => void }) => (
  <section aria-label={`Proposed ${proposal.kind}`} className="practice-proposal" data-phase={phase}>
    <ProposalBody proposal={proposal} />
    {phase === "applying" ? (
      <p role="status" className="proposal-progress t-subhead">
        <span aria-hidden="true" className="proposal-spinner" />
        Applying the change…
      </p>
    ) : proposal.status === "pending" ? (
      <div className="revise-actions">
        <Button disabled={busy} onClick={() => onDecide(true)}>
          Approve {proposal.kind}
        </Button>
        <Button disabled={busy} onClick={() => onDecide(false)}>
          Dismiss
        </Button>
      </div>
    ) : (
      <div className="grid-tight">
        <span className="t-headline">
          {capitalised(proposal.kind)} {proposal.status === "approved" ? "approved" : "dismissed"}
        </span>
        {phase === "opening" && (
          <p role="status" className="proposal-progress t-subhead">
            <span aria-hidden="true" className="proposal-spinner" />
            Done. Opening {appliedRoute(proposal).label}…
          </p>
        )}
      </div>
    )}
  </section>
);
