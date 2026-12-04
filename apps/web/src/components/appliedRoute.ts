import type { Proposal } from "@pgt/contracts";

export type AppliedRoute = { path: string; label: string };

export const appliedRoute = (proposal: Proposal): AppliedRoute => {
  switch (proposal.kind) {
    case "roadmap":
      return { path: "/roadmap/edit", label: "Customize" };
    case "plan":
    case "reschedule":
      return { path: "/roadmap", label: "Plan" };
    case "cards":
      return { path: "/learn/review", label: "Review" };
    case "application":
      return { path: "/career", label: "Career" };
    default:
      return { path: "/", label: "Today" };
  }
};

export const appliedSummary = (proposal: Proposal) => {
  switch (proposal.kind) {
    case "roadmap":
      return proposal.payload.summary;
    case "reschedule":
      return `Moved ${proposal.payload.moves.length} ${proposal.payload.moves.length === 1 ? "task" : "tasks"}`;
    case "cards":
      return `Added ${proposal.payload.cards.length} review ${proposal.payload.cards.length === 1 ? "card" : "cards"}`;
    case "application":
      return `Added ${proposal.payload.company} to your applications`;
    case "track":
      return `Added the ${proposal.payload.name} track`;
    default:
      return "Your change is in place";
  }
};
