import { Fragment } from "react";
import type { InsightsCharts } from "@pgt/contracts";
import { useMotionAllowed } from "../lib/useMotionAllowed";

type Star = InsightsCharts["constellation"][number];

const WIDTH = 320;
const HEIGHT = 200;
const GOLDEN_ANGLE = 2.399963;

const place = (index: number, count: number) => {
  const radius = Math.sqrt((index + 0.5) / count);
  const angle = index * GOLDEN_ANGLE;
  return {
    x: Math.round(WIDTH / 2 + radius * (WIDTH / 2 - 16) * Math.cos(angle)),
    y: Math.round(HEIGHT / 2 + radius * (HEIGHT / 2 - 16) * Math.sin(angle)),
  };
};

export const Constellation = ({ stars }: { stars: Star[] }) => {
  const twinkles = useMotionAllowed()();

  if (stars.length === 0) return <p className="t-subhead c-2">No topics yet</p>;

  return (
    <svg
      role="img"
      aria-label="Topic constellation"
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      className="constellation"
    >
      {stars.map((star, index) => {
        const { x, y } = place(index, stars.length);
        const title = star.mastered ? `${star.topic} (mastered)` : star.topic;
        return (
          <Fragment key={star.topic}>
            <title>{title}</title>
            <circle
              data-topic={star.topic}
              data-mastered={String(star.mastered)}
              cx={x}
              cy={y}
              r={star.mastered ? 6 : 4}
              opacity={star.mastered ? 1 : 0.3 + 0.5 * star.brightness}
              className={twinkles && star.mastered ? "sky-dot twinkle" : "sky-dot"}
            />
          </Fragment>
        );
      })}
    </svg>
  );
};
