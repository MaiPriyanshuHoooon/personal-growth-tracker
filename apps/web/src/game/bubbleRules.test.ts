import { describe, expect, it } from "vitest";
import { BUBBLE_KINDS, comboMultiplier, levelOf, newGame, pop, spawn, step, type Bubble, type Game } from "./bubbleRules";

const bubble = (overrides: Partial<Bubble> = {}): Bubble => ({
  id: 1,
  kind: "plain",
  x: 0.5,
  y: 0.5,
  size: 64,
  speed: 0.1,
  vx: 0,
  vy: -0.1,
  age: 0,
  ...overrides,
});
const withBubbles = (bubbles: Bubble[], overrides: Partial<Game> = {}): Game => ({ ...newGame(), bubbles, ...overrides });
const fixed = (value: number) => () => value;

describe("pop", () => {
  it.each([
    ["plain", 1, 3],
    ["tiny", 3, 3],
    ["gold", 5, 3],
    ["thorn", 0, 2],
    ["ice", 1, 3],
  ] as const)("a %s bubble scores %i and leaves %i lives", (kind, score, lives) => {
    const game = pop(withBubbles([bubble({ kind })]), 1, 1000);
    expect(game.score).toBe(score);
    expect(game.lives).toBe(lives);
    expect(game.bubbles).toHaveLength(0);
  });

  it("chains quick pops into a combo and multiplies the score", () => {
    let game = withBubbles([1, 2, 3, 4].map((id) => bubble({ id })));
    [1, 2, 3, 4].forEach((id, index) => (game = pop(game, id, 1000 + index * 300)));
    expect(game.combo).toBe(4);
    expect(game.score).toBe(1 + 1 + 2 + 2);
  });

  it.each([
    ["a slow pop starts a new chain", 2, "plain", 5000, 1],
    ["a thorn breaks the chain", 2, "thorn", 1200, 0],
  ] as const)("%s", (_label, id, kind, at, combo) => {
    const first = pop(withBubbles([bubble({ id: 1 }), bubble({ id: 2, kind })]), 1, 1000);
    expect(pop(first, id, at).combo).toBe(combo);
  });

  it("ice slows everything for three seconds", () => {
    const game = pop(withBubbles([bubble({ kind: "ice" })]), 1, 1000);
    expect(game.frozenUntil).toBe(4000);
  });

  it("ignores unknown ids and finished games", () => {
    const game = withBubbles([bubble()]);
    expect(pop(game, 99, 1000)).toBe(game);
    const over = withBubbles([bubble()], { lives: 0 });
    expect(pop(over, 1, 1000)).toBe(over);
  });

  it("ends the game when the last life goes", () => {
    const game = pop(withBubbles([bubble({ kind: "thorn" })], { lives: 1 }), 1, 1000);
    expect(game.lives).toBe(0);
    expect(game.over).toBe(true);
  });
});

describe("comboMultiplier and levelOf", () => {
  it.each([
    [0, 1],
    [2, 1],
    [3, 2],
    [6, 3],
    [12, 5],
    [40, 5],
  ])("combo %i multiplies by %i", (combo, multiplier) => expect(comboMultiplier(combo)).toBe(multiplier));

  it.each([
    [0, 1],
    [11, 1],
    [12, 2],
    [100, 9],
    [1000, 10],
  ])("score %i is level %i", (score, level) => expect(levelOf(score)).toBe(level));
});

describe("step", () => {
  it("floats bubbles up by speed and ages them", () => {
    const game = step(withBubbles([bubble({ y: 0.5, speed: 0.2, vy: -0.2 })]), 500, 1000, { moving: true, random: fixed(0.99) });
    expect(game.bubbles[0]?.y).toBeCloseTo(0.4);
    expect(game.bubbles[0]?.age).toBe(500);
  });

  it("moves at half speed while frozen", () => {
    const game = step(withBubbles([bubble({ y: 0.5, speed: 0.2, vy: -0.2 })], { frozenUntil: 2000 }), 500, 1000, { moving: true, random: fixed(0.99) });
    expect(game.bubbles[0]?.y).toBeCloseTo(0.45);
  });

  it.each([
    ["plain", 2, 0],
    ["tiny", 2, 0],
    ["gold", 3, 1],
    ["thorn", 3, 1],
    ["ice", 3, 1],
  ] as const)("an escaped %s bubble leaves %i lives and combo %i", (kind, lives, combo) => {
    const game = step(withBubbles([bubble({ kind, y: 0.01, speed: 1, vy: -1 })], { combo: 1 }), 100, 1000, { moving: true, random: fixed(0.99) });
    expect(game.bubbles).toHaveLength(0);
    expect(game.lives).toBe(lives);
    expect(game.combo).toBe(combo);
  });

  it("bounces off the side walls", () => {
    const game = step(withBubbles([bubble({ x: 0.03, vx: -0.5 })]), 50, 1000, { moving: true, random: fixed(0.99) });
    expect(game.bubbles[0]?.vx).toBeGreaterThan(0);
  });

  it("two bubbles that touch bounce apart and stop overlapping", () => {
    const left = bubble({ id: 1, x: 0.45, vx: 0.3, vy: -0.1 });
    const right = bubble({ id: 2, x: 0.55, vx: -0.3, vy: -0.1 });
    const game = step(withBubbles([left, right]), 16, 1000, { moving: true, random: fixed(0.99), width: 320, height: 200 });
    const [a, b] = game.bubbles;
    expect(a!.vx).toBeLessThan(0);
    expect(b!.vx).toBeGreaterThan(0);
    expect(Math.hypot((b!.x - a!.x) * 320, (b!.y - a!.y) * 200)).toBeGreaterThanOrEqual(63.9);
  });

  it("a tiny bubble is knocked harder than the big one that hits it", () => {
    const big = bubble({ id: 1, x: 0.45, vx: 0.4, vy: -0.1, size: 64 });
    const tiny = bubble({ id: 2, kind: "tiny", x: 0.55, vx: 0, vy: -0.1, size: 40 });
    const game = step(withBubbles([big, tiny]), 16, 1000, { moving: true, random: fixed(0.99), width: 320, height: 200 });
    expect(Math.abs(game.bubbles[1]!.vx)).toBeGreaterThan(Math.abs(game.bubbles[0]!.vx));
  });

  it("a bubble knocked downwards turns back up", () => {
    const game = step(withBubbles([bubble({ y: 0.5, speed: 0.2, vy: 0.5 })]), 1000, 1000, { moving: true, random: fixed(0.99) });
    expect(game.bubbles[0]?.vy).toBeLessThan(0);
  });

  it("without motion, bubbles stay put and escape when their time runs out", () => {
    const still = step(withBubbles([bubble({ age: 0 })]), 1000, 1000, {
      moving: false,
      random: fixed(0.99),
    });
    expect(still.bubbles[0]?.y).toBe(0.5);
    const gone = step(withBubbles([bubble({ age: 3900 })]), 200, 1000, {
      moving: false,
      random: fixed(0.99),
    });
    expect(gone.bubbles).toHaveLength(0);
    expect(gone.lives).toBe(2);
  });

  it("spawns when the timer runs out and does nothing once over", () => {
    const spawned = step(withBubbles([], { nextSpawnIn: 100 }), 200, 1000, {
      moving: true,
      random: fixed(0.5),
    });
    expect(spawned.bubbles).toHaveLength(1);
    const over = withBubbles([], { over: true, nextSpawnIn: 0 });
    expect(step(over, 200, 1000, { moving: true, random: fixed(0.5) })).toBe(over);
  });
});

describe("spawn", () => {
  it.each([
    [0.0, 1, "gold"],
    [0.07, 1, "ice"],
    [0.12, 1, "tiny"],
    [0.5, 1, "plain"],
    [0.9, 1, "plain"],
    [0.95, 1, "thorn"],
    [0.8, 6, "thorn"],
  ] as const)("roll %d on level %i is %s", (roll, level, kind) => {
    expect(spawn(fixed(roll), level, 7).kind).toBe(kind);
  });

  it("starts at the bottom, gets faster each level, and tiny bubbles are smaller and quicker", () => {
    const first = spawn(fixed(0.5), 1, 1);
    const later = spawn(fixed(0.5), 5, 1);
    const tiny = spawn(fixed(0.12), 1, 1);
    expect(first.y).toBe(1.1);
    expect(later.speed).toBeGreaterThan(first.speed);
    expect(tiny.size).toBeLessThan(first.size);
    expect(tiny.speed).toBeGreaterThan(first.speed);
    expect(BUBBLE_KINDS).toContain(first.kind);
  });
});
