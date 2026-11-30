import type { CSSProperties } from "react";

const MAX_GROWTH_DAYS = 30;

export const StreakFlame = ({ days, animated }: { days: number; animated: boolean }) => {
  if (days <= 0) return null;
  const scale = 1 + Math.min(days, MAX_GROWTH_DAYS) / MAX_GROWTH_DAYS;
  return (
    <span role="img" aria-label={`${days}-day streak`} data-animated={animated ? "true" : "false"} className="flame" style={{ "--flame-scale": scale } as CSSProperties}>
      <span aria-hidden="true" className="flame-glyph" />
      <span className="t-footnote flame-text">{days}-day streak</span>
    </span>
  );
};
