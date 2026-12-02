import { sceneWorlds } from "@pgt/design-tokens";
import type { World } from "./registry";
import type { RenderOptions, SceneRenderer } from "./types";

type Shape = "dot" | "petal" | "streak";
type Spec = { count: number; vx: number; vy: number; sway: number; size: number; shape: Shape; alpha: number; ridges: number; ribbons: boolean; waves: boolean };

const specs: Record<World, Spec> = {
  winter: { count: 90, vx: 0.01, vy: 0.05, sway: 0.02, size: 2.4, shape: "dot", alpha: 0.8, ridges: 3, ribbons: false, waves: false },
  autumn: { count: 36, vx: 0.015, vy: 0.04, sway: 0.05, size: 7, shape: "petal", alpha: 0.85, ridges: 2, ribbons: false, waves: false },
  spring: { count: 40, vx: 0.012, vy: 0.03, sway: 0.05, size: 6, shape: "petal", alpha: 0.85, ridges: 3, ribbons: false, waves: false },
  monsoon: { count: 110, vx: -0.03, vy: 0.9, sway: 0, size: 1, shape: "streak", alpha: 0.35, ridges: 0, ribbons: false, waves: false },
  ocean: { count: 14, vx: 0.004, vy: 0, sway: 0.01, size: 1.5, shape: "dot", alpha: 0.5, ridges: 0, ribbons: false, waves: true },
  aurora: { count: 70, vx: 0, vy: 0, sway: 0, size: 1.4, shape: "dot", alpha: 0.9, ridges: 1, ribbons: true, waves: false },
  cosmos: { count: 110, vx: -0.004, vy: 0, sway: 0, size: 1.6, shape: "dot", alpha: 0.9, ridges: 0, ribbons: false, waves: false },
};

const seeded = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

const wrap = (value: number) => ((value % 1) + 1) % 1;
const stillSeconds = 37;

export const createFallbackRenderer = (canvas: HTMLCanvasElement, options: RenderOptions): SceneRenderer => {
  const spec = specs[options.scene];
  const palette = sceneWorlds[options.scene];
  const random = seeded(options.scene.length * 7919);
  const count = Math.max(8, Math.round(spec.count * options.density));
  const particles = Array.from({ length: count }, () => ({ x: random(), y: random(), z: random(), phase: random() * Math.PI * 2 }));
  let handle = 0;
  let running = false;
  let last = 0;
  let clock = stillSeconds;

  const draw = (t: number) => {
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const scale = Math.min(window.devicePixelRatio || 1, 1) * 0.6;
    const w = Math.max(2, Math.round((canvas.clientWidth || window.innerWidth) * scale));
    const h = Math.max(2, Math.round((canvas.clientHeight || window.innerHeight) * scale));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    palette.sky.forEach((stop, index) => sky.addColorStop(index / (palette.sky.length - 1), stop));
    ctx.globalAlpha = 1;
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    if (spec.ribbons) {
      palette.sky.forEach((_stop, band) => {
        const gradient = ctx.createLinearGradient(0, h * 0.1, 0, h * 0.7);
        gradient.addColorStop(0, "transparent");
        gradient.addColorStop(0.5, palette.particle);
        gradient.addColorStop(1, "transparent");
        ctx.globalAlpha = 0.18;
        ctx.fillStyle = gradient;
        ctx.beginPath();
        ctx.moveTo(0, h * 0.7);
        for (let x = 0; x <= w; x += 16) ctx.lineTo(x, h * (0.3 + 0.08 * band) + Math.sin(x / w * 5 + t * 0.2 + band) * h * 0.06);
        ctx.lineTo(w, h * 0.7);
        ctx.closePath();
        ctx.fill();
      });
    }

    if (spec.waves) {
      ctx.strokeStyle = palette.particle;
      ctx.lineWidth = 1;
      for (let row = 0; row < 14; row++) {
        const y = h * (0.52 + 0.46 * (row / 14) ** 1.6);
        ctx.globalAlpha = 0.08 + row * 0.012;
        ctx.beginPath();
        for (let x = 0; x <= w; x += 12) ctx.lineTo(x, y + Math.sin(x / (40 + row * 9) + t * 0.6 + row) * (1 + row * 0.4));
        ctx.stroke();
      }
    }

    for (let ridge = 0; ridge < spec.ridges; ridge++) {
      const base = h * (0.62 + ridge * 0.1);
      ctx.globalAlpha = 0.35 + ridge * 0.25;
      ctx.fillStyle = palette.sky[0];
      ctx.beginPath();
      ctx.moveTo(0, h);
      for (let x = 0; x <= w; x += 8) ctx.lineTo(x, base - h * 0.05 * (Math.sin(x / w * (4 + ridge * 3) + ridge * 2) + Math.sin(x / w * 11 + ridge)) * 0.5);
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fill();
    }

    ctx.fillStyle = palette.particle;
    ctx.strokeStyle = palette.particle;
    particles.forEach((p) => {
      const depth = 0.4 + p.z;
      const x = wrap(p.x + spec.vx * t * depth + Math.sin(t * 0.6 + p.phase) * spec.sway * depth) * w;
      const y = wrap(p.y + spec.vy * t * depth) * h;
      const twinkle = spec.vy === 0 && !spec.waves ? 0.6 + 0.4 * Math.sin(t * (0.8 + p.z * 2) + p.phase) : 1;
      ctx.globalAlpha = spec.alpha * (0.3 + p.z * 0.7) * twinkle;
      const size = spec.size * (0.5 + p.z) * scale * 1.4;
      ctx.beginPath();
      if (spec.shape === "streak") {
        ctx.moveTo(x, y);
        ctx.lineTo(x + 3 * scale, y - 18 * depth * scale);
        ctx.stroke();
        return;
      }
      if (spec.shape === "petal") ctx.ellipse(x, y, size, size * 0.55, t * 0.8 + p.phase, 0, Math.PI * 2);
      else ctx.arc(x, y, size, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.globalAlpha = 1;
  };

  const frame = (now: number) => {
    if (!running) return;
    handle = requestAnimationFrame(frame);
    const interval = 1000 / options.fps;
    const elapsed = now - last;
    if (elapsed < interval - 1) return;
    last = now - (elapsed % interval);
    clock += (Math.min(elapsed, 100) / 1000) * options.speed;
    draw(clock);
  };

  return {
    start: () => {
      if (running) return;
      running = true;
      last = performance.now();
      handle = requestAnimationFrame(frame);
    },
    stop: () => {
      running = false;
      cancelAnimationFrame(handle);
    },
    renderFrame: draw,
    dispose: () => {
      running = false;
      cancelAnimationFrame(handle);
    },
  };
};
