import { describe, expect, it } from "vitest";
import { burstParticles } from "./burst";

const origin = { x: 24, y: 40 };

describe("burstParticles", () => {
  it.each([
    ["full motion keeps the count", 12, "full", 12],
    ["single particle", 1, "full", 1],
    ["zero count", 0, "full", 0],
    ["negative count", -3, "full", 0],
    ["reduced motion", 12, "reduced", 0],
    ["motion off", 12, "off", 0],
  ] as const)("%s: %i particles under %s motion -> %i", (_label, count, motion, expected) => {
    expect(burstParticles(7, count, origin, motion)).toHaveLength(expected);
  });

  it("defaults to full motion", () => {
    expect(burstParticles(7, 10, origin)).toHaveLength(10);
  });

  it.each([1, 7, 42, 9999])("seed %i is deterministic", (seed) => {
    expect(burstParticles(seed, 16, origin)).toEqual(burstParticles(seed, 16, origin));
  });

  it.each([
    [1, 2],
    [7, 42],
  ])("seeds %i and %i give different bursts", (a, b) => {
    expect(burstParticles(a, 16, origin)).not.toEqual(burstParticles(b, 16, origin));
  });

  it.each([1, 7, 42])("seed %i gives bounded specs at the origin, spread around the circle", (seed) => {
    const particles = burstParticles(seed, 24, origin);
    particles.forEach((p) => {
      expect(p.x).toBe(origin.x);
      expect(p.y).toBe(origin.y);
      expect(p.angle).toBeGreaterThanOrEqual(0);
      expect(p.angle).toBeLessThan(360);
      expect(p.distance).toBeGreaterThan(0);
      expect(p.delay).toBeGreaterThanOrEqual(0);
      expect(p.scale).toBeGreaterThan(0);
    });
    expect(new Set(particles.map((p) => Math.round(p.angle))).size).toBeGreaterThan(1);
    expect(Math.max(...particles.map((p) => p.angle)) - Math.min(...particles.map((p) => p.angle))).toBeGreaterThan(180);
  });
});
