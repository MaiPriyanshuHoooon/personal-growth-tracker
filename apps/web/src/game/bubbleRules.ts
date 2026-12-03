export const BUBBLE_KINDS = ["plain", "tiny", "gold", "thorn", "ice"] as const;
export type BubbleKind = (typeof BUBBLE_KINDS)[number];

export type Bubble = {
  id: number;
  kind: BubbleKind;
  x: number;
  y: number;
  size: number;
  speed: number;
  age: number;
};

export type Game = {
  bubbles: Bubble[];
  score: number;
  lives: number;
  combo: number;
  lastPopAt: number;
  frozenUntil: number;
  nextSpawnIn: number;
  nextId: number;
  over: boolean;
};

export type StepOptions = { moving: boolean; random: () => number };

const COMBO_WINDOW_MS = 1000;
const FREEZE_MS = 3000;
const STILL_LIFETIME_MS = 4000;
const POINTS: Record<BubbleKind, number> = {
  plain: 1,
  tiny: 3,
  gold: 5,
  thorn: 0,
  ice: 1,
};
const SIZE: Record<BubbleKind, number> = {
  plain: 64,
  tiny: 40,
  gold: 60,
  thorn: 58,
  ice: 56,
};
const PACE: Record<BubbleKind, number> = {
  plain: 1,
  tiny: 1.6,
  gold: 1.25,
  thorn: 1,
  ice: 0.9,
};
const COSTS_LIFE_ON_ESCAPE: ReadonlySet<BubbleKind> = new Set(["plain", "tiny"]);

export const newGame = (): Game => ({
  bubbles: [],
  score: 0,
  lives: 3,
  combo: 0,
  lastPopAt: -Infinity,
  frozenUntil: 0,
  nextSpawnIn: 400,
  nextId: 1,
  over: false,
});

export const comboMultiplier = (combo: number) => Math.min(5, 1 + Math.floor(combo / 3));

export const levelOf = (score: number) => Math.min(10, 1 + Math.floor(score / 15));

const spawnInterval = (level: number) => Math.max(350, 1100 - 80 * (level - 1));

const kindFor = (roll: number, level: number): BubbleKind => {
  if (roll < 0.06) return "gold";
  if (roll < 0.1) return "ice";
  if (roll < 0.22) return "tiny";
  if (roll > 1 - Math.min(0.25, 0.03 * (level - 1))) return "thorn";
  return "plain";
};

export const spawn = (random: () => number, level: number, id: number): Bubble => {
  const kind = kindFor(random(), level);
  return {
    id,
    kind,
    x: 0.1 + random() * 0.8,
    y: 1.1,
    size: SIZE[kind],
    speed: 0.16 * (1 + 0.15 * (level - 1)) * PACE[kind],
    age: 0,
  };
};

const loseLife = (game: Game): Game => {
  const lives = Math.max(0, game.lives - 1);
  return { ...game, lives, combo: 0, over: lives === 0 };
};

export const pop = (game: Game, id: number, now: number): Game => {
  const target = game.bubbles.find((bubble) => bubble.id === id);
  if (!target || game.over || game.lives === 0) return game;
  const rest = {
    ...game,
    bubbles: game.bubbles.filter((bubble) => bubble.id !== id),
  };
  if (target.kind === "thorn") return loseLife(rest);
  const combo = now - game.lastPopAt <= COMBO_WINDOW_MS ? game.combo + 1 : 1;
  return {
    ...rest,
    combo,
    lastPopAt: now,
    score: game.score + POINTS[target.kind] * comboMultiplier(combo),
    frozenUntil: target.kind === "ice" ? now + FREEZE_MS : game.frozenUntil,
  };
};

export const step = (game: Game, elapsedMs: number, now: number, { moving, random }: StepOptions): Game => {
  if (game.over) return game;
  const pace = now < game.frozenUntil ? 0.5 : 1;
  const advanced = game.bubbles.map((bubble) => ({
    ...bubble,
    age: bubble.age + elapsedMs,
    y: moving ? bubble.y - bubble.speed * pace * (elapsedMs / 1000) : bubble.y,
  }));
  const escaped = (bubble: Bubble) => (moving ? bubble.y <= -0.05 : bubble.age >= STILL_LIFETIME_MS);
  let next: Game = {
    ...game,
    bubbles: advanced.filter((bubble) => !escaped(bubble)),
  };
  for (const bubble of advanced.filter(escaped)) if (COSTS_LIFE_ON_ESCAPE.has(bubble.kind)) next = loseLife(next);
  if (next.over) return { ...next, bubbles: [] };
  const timer = next.nextSpawnIn - elapsedMs;
  if (timer > 0) return { ...next, nextSpawnIn: timer };
  const level = levelOf(next.score);
  const born = spawn(random, level, next.nextId);
  return {
    ...next,
    bubbles: [...next.bubbles, moving ? born : { ...born, y: 0.15 + random() * 0.7 }],
    nextId: next.nextId + 1,
    nextSpawnIn: spawnInterval(level),
  };
};
