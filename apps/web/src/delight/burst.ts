import type { Motion } from "../lib/theme";

export type Particle = { angle: number; distance: number; delay: number; scale: number; x: number; y: number };

const mulberry32 = (seed: number) => {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

export const burstParticles = (seed: number, count: number, origin: { x: number; y: number }, motion: Motion = "full"): Particle[] => {
  if (motion !== "full" || count <= 0) return [];
  const random = mulberry32(seed);
  return Array.from({ length: count }, (_, index) => ({
    angle: ((index + random() * 0.8) / count) * 360,
    distance: 20 + random() * 24,
    delay: random() * 0.06,
    scale: 0.5 + random() * 0.7,
    x: origin.x,
    y: origin.y,
  }));
};
