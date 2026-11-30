import type { Scene } from "../lib/theme";
import { particleCount } from "./gating";
import { seasonFor, type Season } from "./season";

export type SceneRenderer = { start: () => void; stop: () => void };

type Particle = { x: number; y: number; z: number; phase: number; pick: number };
type Palette = Record<string, string>;
type Frame = { ctx: CanvasRenderingContext2D; w: number; h: number; t: number; dt: number; parts: Particle[]; pal: Palette };

const frameMs = 1000 / 30;
const maxDpr = 2;
const paletteKeys = [
  "snow", "petal", "shimmer", "rain", "leaf-a", "leaf-b", "leaf-c", "star", "star-warm", "star-cool",
  "nebula-a", "nebula-b", "ripple", "aurora-mint",
];

const readPalette = (): Palette => {
  const style = getComputedStyle(document.documentElement);
  const pal: Palette = { tint: style.getPropertyValue("--tint").trim(), tintStrong: style.getPropertyValue("--tint-strong").trim() };
  paletteKeys.forEach((key) => (pal[key] = style.getPropertyValue(`--scene-${key}`).trim()));
  return pal;
};

const seed = (): Particle => ({ x: Math.random(), y: Math.random(), z: Math.random(), phase: Math.random() * Math.PI * 2, pick: Math.random() });

const wrap = (value: number, size: number) => ((value % size) + size) % size;

const dot = (f: Frame, x: number, y: number, radius: number, color: string, alpha: number) => {
  f.ctx.globalAlpha = alpha;
  f.ctx.fillStyle = color;
  f.ctx.beginPath();
  f.ctx.arc(x, y, radius, 0, Math.PI * 2);
  f.ctx.fill();
};

const falling = (f: Frame, speed: number, sway: number, paint: (p: Particle, x: number, y: number) => void) => {
  f.parts.forEach((p) => {
    p.y += (speed * (0.4 + p.z) * f.dt) / f.h;
    if (p.y > 1.05) p.y = -0.05;
    paint(p, wrap(p.x * f.w + Math.sin(f.t * 0.6 + p.phase) * sway * (0.4 + p.z), f.w), p.y * f.h);
  });
};

const petal = (f: Frame, x: number, y: number, size: number, rotation: number, color: string, alpha: number) => {
  f.ctx.save();
  f.ctx.globalAlpha = alpha;
  f.ctx.fillStyle = color;
  f.ctx.translate(x, y);
  f.ctx.rotate(rotation);
  f.ctx.beginPath();
  f.ctx.ellipse(0, 0, size, size * 0.55, 0, 0, Math.PI * 2);
  f.ctx.fill();
  f.ctx.restore();
};

const seasonDrawers: Record<Season, (f: Frame) => void> = {
  winter: (f) => falling(f, 36, 18, (p, x, y) => dot(f, x, y, 1 + p.z * 2.4, f.pal["snow"] ?? "", 0.45 + p.z * 0.4)),
  spring: (f) =>
    falling(f, 30, 44, (p, x, y) => petal(f, x, y, 3 + p.z * 4, f.t * 0.8 + p.phase, f.pal["petal"] ?? "", 0.5 + p.z * 0.4)),
  summer: (f) =>
    f.parts.forEach((p) => {
      p.y -= (14 * (0.3 + p.z) * f.dt) / f.h;
      if (p.y < -0.05) p.y = 1.05;
      const glow = 0.5 + 0.5 * Math.sin(f.t * 1.2 + p.phase);
      dot(f, wrap(p.x * f.w + Math.sin(f.t * 0.4 + p.phase) * 22, f.w), p.y * f.h, 1.2 + p.z * 2.2, f.pal["shimmer"] ?? "", 0.15 + glow * 0.5);
    }),
  monsoon: (f) => {
    const { ctx } = f;
    ctx.strokeStyle = f.pal["rain"] ?? "";
    ctx.lineWidth = 1;
    f.parts.forEach((p) => {
      p.y += (520 * (0.5 + p.z) * f.dt) / f.h;
      if (p.y > 1.05) p.y = -0.1;
      const x = p.x * f.w;
      const y = p.y * f.h;
      const length = 12 + p.z * 22;
      ctx.globalAlpha = 0.2 + p.z * 0.3;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - length * 0.18, y - length);
      ctx.stroke();
    });
  },
  autumn: (f) =>
    falling(f, 34, 52, (p, x, y) => {
      const leaf = p.pick < 0.34 ? "leaf-a" : p.pick < 0.67 ? "leaf-b" : "leaf-c";
      petal(f, x, y, 4 + p.z * 5, f.t * 1.1 + p.phase * 2, f.pal[leaf] ?? "", 0.55 + p.z * 0.35);
    }),
};

const nebula = (f: Frame, cx: number, cy: number, radius: number, color: string, alpha: number) => {
  const gradient = f.ctx.createRadialGradient(cx, cy, 0, cx, cy, radius);
  gradient.addColorStop(0, color);
  gradient.addColorStop(1, "transparent");
  f.ctx.globalAlpha = alpha;
  f.ctx.fillStyle = gradient;
  f.ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);
};

const cosmos = (f: Frame) => {
  const reach = Math.max(f.w, f.h);
  nebula(f, f.w * (0.3 + 0.05 * Math.sin(f.t * 0.05)), f.h * 0.25, reach * 0.6, f.pal["nebula-a"] ?? "", 0.55);
  nebula(f, f.w * (0.75 + 0.05 * Math.cos(f.t * 0.04)), f.h * 0.8, reach * 0.55, f.pal["nebula-b"] ?? "", 0.5);
  f.parts.forEach((p) => {
    p.x -= (0.002 + p.z * 0.012) * f.dt;
    if (p.x < 0) p.x += 1;
    const color = p.pick < 0.6 ? "star" : p.pick < 0.8 ? "star-warm" : "star-cool";
    const twinkle = 0.55 + 0.45 * Math.sin(f.t * (0.8 + p.z * 2.2) + p.phase);
    dot(f, p.x * f.w, p.y * f.h, 0.5 + p.z * p.z * 1.7, f.pal[color] ?? "", twinkle * (0.35 + p.z * 0.65));
  });
};

const ribbons = [
  { key: "tint", base: 0.12, amp: 0.05, wave: 2.1, speed: 0.12, thick: 0.28, alpha: 0.5 },
  { key: "tintStrong", base: 0.2, amp: 0.06, wave: 1.5, speed: -0.09, thick: 0.3, alpha: 0.38 },
  { key: "aurora-mint", base: 0.08, amp: 0.04, wave: 2.8, speed: 0.07, thick: 0.22, alpha: 0.3 },
] as const;

const aurora = (f: Frame) => {
  const { ctx, w, h } = f;
  const step = Math.max(16, Math.round(w / 48));
  ribbons.forEach((r, index) => {
    const color = f.pal[r.key] ?? "";
    const top = (x: number) => h * (r.base + r.amp * Math.sin((x / w) * Math.PI * r.wave + f.t * r.speed * 4 + index));
    const gradient = ctx.createLinearGradient(0, 0, 0, h * (r.base + r.thick + r.amp));
    gradient.addColorStop(0, "transparent");
    gradient.addColorStop(0.35, color);
    gradient.addColorStop(1, "transparent");
    ctx.globalAlpha = r.alpha * (0.8 + 0.2 * Math.sin(f.t * 0.3 + index));
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.moveTo(0, top(0));
    for (let x = step; x <= w + step; x += step) ctx.lineTo(x, top(x));
    for (let x = w + step; x >= 0; x -= step) ctx.lineTo(x, top(x) + h * r.thick);
    ctx.closePath();
    ctx.fill();
  });
};

const ocean = (f: Frame) => {
  const { ctx } = f;
  ctx.strokeStyle = f.pal["ripple"] ?? "";
  ctx.lineWidth = 1.5;
  const reach = Math.min(f.w, 520);
  f.parts.forEach((p, index) => {
    if (index % 3 !== 0) return;
    const life = wrap(f.t * (0.05 + p.z * 0.06) + p.phase, 1);
    ctx.globalAlpha = Math.sin(life * Math.PI) * 0.32;
    ctx.beginPath();
    ctx.ellipse(p.x * f.w, p.y * f.h, 20 + life * reach * (0.2 + p.z * 0.3), (20 + life * reach * (0.2 + p.z * 0.3)) * 0.5, 0, 0, Math.PI * 2);
    ctx.stroke();
  });
  f.parts.forEach((p, index) => {
    if (index % 3 === 0) return;
    const sway = Math.sin(f.t * 0.3 + p.phase);
    dot(f, wrap(p.x * f.w + sway * 30, f.w), wrap(p.y * f.h + Math.cos(f.t * 0.25 + p.phase) * 20, f.h), 1 + p.z * 2, f.pal["ripple"] ?? "", 0.08 + p.z * 0.14);
  });
};

const drawerFor = (scene: Scene): ((f: Frame) => void) => {
  if (scene === "cosmos") return cosmos;
  if (scene === "aurora") return aurora;
  if (scene === "ocean") return ocean;
  return seasonDrawers[seasonFor(new Date())];
};

export const createCanvasRenderer = (canvas: HTMLCanvasElement, scene: Scene): SceneRenderer => {
  const ctx = canvas.getContext("2d");
  if (!ctx) return { start: () => undefined, stop: () => undefined };

  const draw = drawerFor(scene);
  let handle = 0;
  let running = false;
  let last = 0;
  let clock = 0;
  let frames = 0;
  let w = 0;
  let h = 0;
  let dpr = 1;
  const parts: Particle[] = [];
  let pal = readPalette();

  const resize = () => {
    dpr = Math.min(maxDpr, window.devicePixelRatio || 1);
    w = window.innerWidth;
    h = window.innerHeight;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    const count = particleCount(w, h);
    while (parts.length < count) parts.push(seed());
    parts.length = count;
  };

  const frame = (now: number) => {
    if (!running) return;
    handle = requestAnimationFrame(frame);
    const elapsed = now - last;
    if (elapsed < frameMs - 2) return;
    last = now;
    const dt = Math.min(0.1, elapsed / 1000);
    clock += dt;
    if (frames++ % 60 === 0) pal = readPalette();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    draw({ ctx, w, h, t: clock, dt, parts, pal });
    ctx.globalAlpha = 1;
  };

  return {
    start: () => {
      if (running) return;
      running = true;
      resize();
      window.addEventListener("resize", resize);
      last = performance.now();
      handle = requestAnimationFrame(frame);
    },
    stop: () => {
      running = false;
      cancelAnimationFrame(handle);
      window.removeEventListener("resize", resize);
    },
  };
};
