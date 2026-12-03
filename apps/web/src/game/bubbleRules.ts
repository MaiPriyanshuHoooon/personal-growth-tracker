export const BUBBLE_KINDS = ["plain", "tiny", "gold", "thorn", "ice"] as const;
export type BubbleKind = (typeof BUBBLE_KINDS)[number];

export type Bubble = { id: number; kind: BubbleKind; x: number; y: number; size: number; speed: number; vx: number; vy: number; age: number };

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

export type StepOptions = { moving: boolean; random: () => number; width?: number; height?: number };

const COMBO_WINDOW_MS = 1000;
const FREEZE_MS = 3000;
const STILL_LIFETIME_MS = 3000;
const RISE_PULL_PER_S = 3;
const DRIFT_DAMPING_PER_S = 0.4;
const POINTS: Record<BubbleKind, number> = { plain: 1, tiny: 3, gold: 5, thorn: 0, ice: 1 };
const SIZE: Record<BubbleKind, number> = { plain: 64, tiny: 40, gold: 60, thorn: 58, ice: 56 };
const PACE: Record<BubbleKind, number> = { plain: 1, tiny: 1.6, gold: 1.25, thorn: 1, ice: 0.9 };
const COSTS_LIFE_ON_ESCAPE: ReadonlySet<BubbleKind> = new Set(["plain", "tiny"]);

export const newGame = (): Game => ({ bubbles: [], score: 0, lives: 3, combo: 0, lastPopAt: -Infinity, frozenUntil: 0, nextSpawnIn: 400, nextId: 1, over: false });

export const comboMultiplier = (combo: number) => Math.min(5, 1 + Math.floor(combo / 3));

export const levelOf = (score: number) => Math.min(10, 1 + Math.floor(score / 12));

const spawnInterval = (level: number) => Math.max(280, 850 - 65 * (level - 1));

const kindFor = (roll: number, level: number): BubbleKind => {
  if (roll < 0.06) return "gold";
  if (roll < 0.1) return "ice";
  if (roll < 0.22) return "tiny";
  if (roll > 1 - Math.min(0.3, 0.06 + 0.03 * (level - 1))) return "thorn";
  return "plain";
};

export const spawn = (random: () => number, level: number, id: number): Bubble => {
  const kind = kindFor(random(), level);
  const speed = 0.24 * (1 + 0.18 * (level - 1)) * PACE[kind];
  return { id, kind, x: 0.1 + random() * 0.8, y: 1.1, size: SIZE[kind], speed, vx: (random() - 0.5) * 0.16, vy: -speed, age: 0 };
};

const loseLife = (game: Game): Game => {
  const lives = Math.max(0, game.lives - 1);
  return { ...game, lives, combo: 0, over: lives === 0 };
};

export const pop = (game: Game, id: number, now: number): Game => {
  const target = game.bubbles.find((bubble) => bubble.id === id);
  if (!target || game.over || game.lives === 0) return game;
  const rest = { ...game, bubbles: game.bubbles.filter((bubble) => bubble.id !== id) };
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

const mass = (bubble: Bubble) => bubble.size * bubble.size;

const collide = (bubbles: Bubble[], width: number, height: number) => {
  const next = bubbles.map((bubble) => ({ ...bubble }));
  for (let i = 0; i < next.length; i += 1) {
    for (let j = i + 1; j < next.length; j += 1) {
      const a = next[i]!;
      const b = next[j]!;
      const dx = (b.x - a.x) * width;
      const dy = (b.y - a.y) * height;
      const distance = Math.hypot(dx, dy) || 0.001;
      const reach = (a.size + b.size) / 2;
      if (distance >= reach) continue;
      const nx = dx / distance;
      const ny = dy / distance;
      const ma = mass(a);
      const mb = mass(b);
      const approach = (b.vx - a.vx) * width * nx + (b.vy - a.vy) * height * ny;
      if (approach < 0) {
        const impulse = (2 * approach) / (ma + mb);
        a.vx += (impulse * mb * nx) / width;
        a.vy += (impulse * mb * ny) / height;
        b.vx -= (impulse * ma * nx) / width;
        b.vy -= (impulse * ma * ny) / height;
      }
      const push = reach - distance;
      a.x -= (push * (mb / (ma + mb)) * nx) / width;
      a.y -= (push * (mb / (ma + mb)) * ny) / height;
      b.x += (push * (ma / (ma + mb)) * nx) / width;
      b.y += (push * (ma / (ma + mb)) * ny) / height;
    }
  }
  return next;
};

const glide = (bubble: Bubble, seconds: number, pace: number, width: number): Bubble => {
  const pull = Math.min(1, seconds * RISE_PULL_PER_S);
  const damping = Math.max(0, 1 - seconds * DRIFT_DAMPING_PER_S);
  const radius = bubble.size / 2 / width;
  let x = bubble.x + bubble.vx * pace * seconds;
  let vx = bubble.vx * damping;
  if (x < radius) [x, vx] = [radius, Math.abs(vx)];
  if (x > 1 - radius) [x, vx] = [1 - radius, -Math.abs(vx)];
  return { ...bubble, x, vx, y: bubble.y + bubble.vy * pace * seconds, vy: bubble.vy + (-bubble.speed - bubble.vy) * pull };
};

export const step = (game: Game, elapsedMs: number, now: number, { moving, random, width = 320, height = 200 }: StepOptions): Game => {
  if (game.over) return game;
  const pace = now < game.frozenUntil ? 0.5 : 1;
  const aged = game.bubbles.map((bubble) => ({ ...bubble, age: bubble.age + elapsedMs }));
  const advanced = moving ? collide(aged.map((bubble) => glide(bubble, elapsedMs / 1000, pace, width)), width, height) : aged;
  const escaped = (bubble: Bubble) => (moving ? bubble.y <= -0.05 : bubble.age >= STILL_LIFETIME_MS);
  let next: Game = { ...game, bubbles: advanced.filter((bubble) => !escaped(bubble)) };
  for (const bubble of advanced.filter(escaped)) if (COSTS_LIFE_ON_ESCAPE.has(bubble.kind)) next = loseLife(next);
  if (next.over) return { ...next, bubbles: [] };
  const timer = next.nextSpawnIn - elapsedMs;
  if (timer > 0) return { ...next, nextSpawnIn: timer };
  const level = levelOf(next.score);
  const born = spawn(random, level, next.nextId);
  return { ...next, bubbles: [...next.bubbles, moving ? born : { ...born, y: 0.15 + random() * 0.7 }], nextId: next.nextId + 1, nextSpawnIn: spawnInterval(level) };
};
