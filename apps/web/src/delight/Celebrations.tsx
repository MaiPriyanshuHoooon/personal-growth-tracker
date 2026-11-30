import type { CSSProperties } from "react";
import { burstParticles } from "./burst";

const vars = (values: Record<string, string | number>) => values as CSSProperties;
const polar = (angle: number, distance: number) => ({ dx: Math.cos((angle * Math.PI) / 180) * distance, dy: Math.sin((angle * Math.PI) / 180) * distance });

const BURST_COUNT = 12;
const STAR_COUNT = 3;
const CONFETTI_COUNT = 30;
const SPARK_COUNT = 16;

export const TickBurst = ({ seed, cosmos }: { seed: number; cosmos: boolean }) => (
  <span aria-hidden="true" data-testid="tick-burst" data-variant={cosmos ? "shooting-star" : "burst"} className="burst">
    {cosmos
      ? Array.from({ length: STAR_COUNT }, (_, index) => <span key={index} className="star" style={vars({ "--delay": `${index * 0.07}s`, "--lane": index - 1 })} />)
      : burstParticles(seed, BURST_COUNT, { x: 0, y: 0 }).map((p, index) => {
          const { dx, dy } = polar(p.angle, p.distance);
          return <span key={index} className="dot" style={vars({ "--dx": `${dx}px`, "--dy": `${dy}px`, "--delay": `${p.delay}s`, "--scale": p.scale })} />;
        })}
  </span>
);

export const Celebration = ({ seed, cosmos }: { seed: number; cosmos: boolean }) => (
  <div aria-hidden="true" data-testid="confetti" data-variant={cosmos ? "supernova" : "confetti"} className="celebrate">
    {cosmos ? (
      <>
        <span className="nova-flash" />
        <span className="nova-ring" />
        {burstParticles(seed, SPARK_COUNT, { x: 0, y: 0 }).map((p, index) => {
          const { dx, dy } = polar(p.angle, p.distance * 5);
          return <span key={index} className="spark" style={vars({ "--dx": `${dx}px`, "--dy": `${dy}px`, "--delay": `${p.delay}s`, "--scale": p.scale })} />;
        })}
      </>
    ) : (
      burstParticles(seed, CONFETTI_COUNT, { x: 0, y: 0 }).map((p, index) => {
        const { dx, dy } = polar(p.angle, p.distance * 6);
        return <span key={index} className="piece" style={vars({ "--dx": `${dx}px`, "--dy": `${dy}px`, "--delay": `${p.delay}s`, "--rot": `${p.angle * 2}deg`, "--scale": p.scale })} />;
      })
    )}
  </div>
);
