import { sceneWorlds } from "@pgt/design-tokens";
import type { World } from "./registry";
import type { RenderOptions, SceneRenderer } from "./types";

type Shape = "dot" | "leaf" | "petal" | "streak";
type Sun = { x: number; y: number; radius: number; glow: string };
type Spec = {
  count: number;
  vx: number;
  vy: number;
  sway: number;
  size: number;
  shape: Shape;
  alpha: number;
  ridges: number;
  ribbons: boolean;
  waves: boolean;
  sun: Sun | null;
  gusts: boolean;
  colors: readonly string[] | null;
};

const specs: Record<World, Spec> = {
  autumn: {
    count: 40,
    vx: 0.02,
    vy: 0.045,
    sway: 0.05,
    size: 9,
    shape: "leaf",
    alpha: 0.95,
    ridges: 2,
    ribbons: false,
    waves: false,
    sun: { x: 0.34, y: 0.16, radius: 0.05, glow: "#ffd28a" },
    gusts: false,
    colors: ["#b8261a", "#e8641c", "#f0a82a", "#7a3a14"],
  },
  ocean: {
    count: 14,
    vx: 0.004,
    vy: 0,
    sway: 0.01,
    size: 1.5,
    shape: "dot",
    alpha: 0.5,
    ridges: 0,
    ribbons: false,
    waves: true,
    sun: { x: 0.62, y: 0.47, radius: 0.06, glow: "#ffd9a0" },
    gusts: false,
    colors: null,
  },
  aurora: { count: 70, vx: 0, vy: 0, sway: 0, size: 1.4, shape: "dot", alpha: 0.9, ridges: 1, ribbons: true, waves: false, sun: null, gusts: false, colors: null },
  sakura: {
    count: 48,
    vx: 0.06,
    vy: 0.02,
    sway: 0.03,
    size: 6,
    shape: "petal",
    alpha: 0.95,
    ridges: 2,
    ribbons: false,
    waves: false,
    sun: { x: 0.78, y: 0.22, radius: 0.045, glow: "#fff2f4" },
    gusts: true,
    colors: ["#ffd0de", "#f7a1bf", "#fff0f4"],
  },
};

export const windTravel = (t: number) => 0.3 * t + 0.28 * (t - Math.sin(t * 0.55) / 0.55) + 0.12 * (t - Math.sin(t * 1.7 + 1) / 1.7);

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
    const scale = Math.min(window.devicePixelRatio || 1, 1) * (window.innerWidth < 768 ? 0.9 : 0.6);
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

    if (spec.sun) {
      const { x, y, radius, glow } = spec.sun;
      const halo = ctx.createRadialGradient(x * w, y * h, 0, x * w, y * h, Math.max(w, h) * radius * 6);
      halo.addColorStop(0, glow);
      halo.addColorStop(0.18, glow);
      halo.addColorStop(1, "transparent");
      ctx.globalAlpha = 0.55;
      ctx.fillStyle = halo;
      ctx.fillRect(0, 0, w, h);
      ctx.globalAlpha = 0.9;
      ctx.beginPath();
      ctx.arc(x * w, y * h, Math.max(w, h) * radius * 0.5, 0, Math.PI * 2);
      ctx.fill();
    }

    if (spec.ribbons) {
      palette.sky.forEach((_stop, band) => {
        const gradient = ctx.createLinearGradient(0, h * 0.1, 0, h * 0.7);
        gradient.addColorStop(0, "transparent");
        gradient.addColorStop(0.5, band % 2 ? "#9a6cf0" : palette.particle);
        gradient.addColorStop(1, "transparent");
        ctx.globalAlpha = 0.3;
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
    const travel = spec.gusts ? windTravel(t) : t;
    particles.forEach((p, index) => {
      const depth = 0.4 + p.z;
      const x = wrap(p.x + spec.vx * travel * depth + Math.sin(t * 0.6 + p.phase) * spec.sway * depth) * w;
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
      if (spec.colors) ctx.fillStyle = spec.colors[index % spec.colors.length]!;
      const angle = t * (spec.gusts ? 2.2 : 0.8) + p.phase;
      const flip = Math.max(0.25, Math.abs(Math.cos(t * 1.4 + p.phase)));
      if (spec.shape === "leaf") {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(angle);
        ctx.scale(flip, 1);
        ctx.moveTo(0, -size);
        ctx.quadraticCurveTo(size * 0.9, 0, 0, size);
        ctx.quadraticCurveTo(-size * 0.9, 0, 0, -size);
        ctx.restore();
      } else if (spec.shape === "petal") ctx.ellipse(x, y, size, size * 0.6 * flip, angle, 0, Math.PI * 2);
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
