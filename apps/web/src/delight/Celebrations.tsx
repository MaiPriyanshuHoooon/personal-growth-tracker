import type { CSSProperties } from "react";
import { burstParticles } from "./burst";

const vars = (values: Record<string, string | number>) => values as CSSProperties;
const polar = (angle: number, distance: number) => ({ dx: Math.cos((angle * Math.PI) / 180) * distance, dy: Math.sin((angle * Math.PI) / 180) * distance });

const BURST_COUNT = 12;
const CONFETTI_COUNT = 30;

export const TickBurst = ({ seed }: { seed: number }) => (
  <span aria-hidden="true" data-testid="tick-burst" data-variant="burst" className="burst">
    {burstParticles(seed, BURST_COUNT, { x: 0, y: 0 }).map((p, index) => {
      const { dx, dy } = polar(p.angle, p.distance);
      return <span key={index} className="dot" style={vars({ "--dx": `${dx}px`, "--dy": `${dy}px`, "--delay": `${p.delay}s`, "--scale": p.scale })} />;
    })}
  </span>
);

export const Celebration = ({ seed }: { seed: number }) => (
  <div aria-hidden="true" data-testid="confetti" data-variant="confetti" className="celebrate">
    {burstParticles(seed, CONFETTI_COUNT, { x: 0, y: 0 }).map((p, index) => {
      const { dx, dy } = polar(p.angle, p.distance * 6);
      return <span key={index} className="piece" style={vars({ "--dx": `${dx}px`, "--dy": `${dy}px`, "--delay": `${p.delay}s`, "--rot": `${p.angle * 2}deg`, "--scale": p.scale })} />;
    })}
  </div>
);
