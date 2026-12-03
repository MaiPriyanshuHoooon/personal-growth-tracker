import { loaderFor } from "./registry";
import type { RenderOptions, SceneRenderer } from "./types";

const vertexSource = "attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}";
const precisionHeader = "#ifdef GL_FRAGMENT_PRECISION_HIGH\nprecision highp float;\n#else\nprecision mediump float;\n#endif\n";
const resolutionScale = () => (window.innerWidth < 768 ? 0.9 : 0.75);
const startClock = 37;
const fallbackTint: [number, number, number] = [0.55, 0.5, 0.9];

const parseColor = (raw: string): [number, number, number] | null => {
  const hex = /^#([0-9a-f]{3,8})$/i.exec(raw)?.[1];
  if (hex && (hex.length === 3 || hex.length >= 6)) {
    const full = hex.length === 3 ? [...hex].map((c) => c + c).join("") : hex;
    return [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16) / 255) as [number, number, number];
  }
  const rgb = /^rgba?\(\s*([\d.]+)[ ,]+([\d.]+)[ ,]+([\d.]+)/.exec(raw);
  return rgb ? ([1, 2, 3].map((i) => Number(rgb[i]) / 255) as [number, number, number]) : null;
};

const readTint = () => parseColor(getComputedStyle(document.documentElement).getPropertyValue("--tint").trim()) ?? fallbackTint;

const compile = (gl: WebGLRenderingContext, type: number, source: string) => {
  const shader = gl.createShader(type);
  if (!shader) throw new Error("shader allocation failed");
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader) ?? "shader compile failed");
  return shader;
};

const build = (canvas: HTMLCanvasElement, fragmentSource: string) => {
  const gl = canvas.getContext("webgl", { antialias: false, alpha: false, depth: false, stencil: false, powerPreference: "low-power" });
  if (!gl) throw new Error("webgl unavailable");
  const program = gl.createProgram();
  if (!program) throw new Error("program allocation failed");
  gl.attachShader(program, compile(gl, gl.VERTEX_SHADER, vertexSource));
  gl.attachShader(program, compile(gl, gl.FRAGMENT_SHADER, precisionHeader + fragmentSource));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) ?? "program link failed");
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const position = gl.getAttribLocation(program, "p");
  gl.enableVertexAttribArray(position);
  gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
  const at = (name: string) => gl.getUniformLocation(program, name);
  return {
    gl,
    time: at("uTime"),
    resolution: at("uResolution"),
    density: at("uDensity"),
    speed: at("uSpeed"),
    tint: at("uTint"),
    photoSize: at("uPhotoSize"),
    lose: gl.getExtension("WEBGL_lose_context"),
  };
};

type Live = ReturnType<typeof build>;

const loadPhoto = (live: Live, url: string, onReady: () => void) => {
  const { gl } = live;
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([214, 168, 190, 255]));
  gl.uniform2f(live.photoSize, 1, 1);
  const image = new Image();
  image.decoding = "async";
  image.onload = () => {
    if (gl.isContextLost()) return;
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
    gl.uniform2f(live.photoSize, image.naturalWidth, image.naturalHeight);
    onReady();
  };
  image.src = url;
};

export const createGlRenderer = (canvas: HTMLCanvasElement, options: RenderOptions): SceneRenderer => {
  let live: Live | null = null;
  let running = false;
  let disposed = false;
  let failed = false;
  let handle = 0;
  let last = 0;
  let clock = startClock;
  let lastDrawn = startClock;
  let pendingStill: number | null = null;
  let tint = fallbackTint;
  let frames = 0;

  const fail = () => {
    if (failed || disposed) return;
    failed = true;
    canvas.dispatchEvent(new Event("webglcontextlost"));
  };

  const fit = (target: Live) => {
    const scale = Math.min(window.devicePixelRatio || 1, 1) * resolutionScale();
    const width = Math.max(2, Math.round((canvas.clientWidth || window.innerWidth) * scale));
    const height = Math.max(2, Math.round((canvas.clientHeight || window.innerHeight) * scale));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    target.gl.viewport(0, 0, width, height);
  };

  const draw = (seconds: number) => {
    if (!live || disposed) return;
    const { gl } = live;
    fit(live);
    if (frames++ % 90 === 0) tint = readTint();
    lastDrawn = seconds;
    gl.uniform1f(live.time, seconds);
    gl.uniform2f(live.resolution, canvas.width, canvas.height);
    gl.uniform1f(live.density, options.density);
    gl.uniform1f(live.speed, options.speed);
    gl.uniform3f(live.tint, tint[0], tint[1], tint[2]);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };

  const frame = (now: number) => {
    if (!running || !live) return;
    handle = requestAnimationFrame(frame);
    const interval = 1000 / options.fps;
    const elapsed = now - last;
    if (elapsed < interval - 1) return;
    last = now - (elapsed % interval);
    clock += (Math.min(elapsed, 100) / 1000) * options.speed;
    draw(clock);
  };

  const onResize = () => {
    if (live && !running) draw(lastDrawn);
  };
  window.addEventListener("resize", onResize);

  const load = loaderFor(options.scene);
  void (load ? load() : Promise.reject(new Error("unknown scene")))
    .then(({ fragmentSource, photo }) => {
      if (disposed) return;
      live = build(canvas, fragmentSource);
      if (photo) loadPhoto(live, photo, () => draw(lastDrawn));
      tint = readTint();
      if (pendingStill !== null) draw(pendingStill);
      else if (running) {
        last = performance.now();
        handle = requestAnimationFrame(frame);
      }
    })
    .catch(fail);

  return {
    start: () => {
      if (running || disposed) return;
      running = true;
      if (!live) return;
      last = performance.now();
      handle = requestAnimationFrame(frame);
    },
    stop: () => {
      running = false;
      cancelAnimationFrame(handle);
    },
    renderFrame: (seconds) => {
      pendingStill = seconds;
      draw(seconds);
    },
    dispose: () => {
      disposed = true;
      running = false;
      cancelAnimationFrame(handle);
      window.removeEventListener("resize", onResize);
      live?.lose?.loseContext();
      live = null;
    },
  };
};

export const supportsWebGL = () => {
  try {
    const probe = document.createElement("canvas");
    const gl = probe.getContext("webgl");
    gl?.getExtension("WEBGL_lose_context")?.loseContext();
    return gl !== null;
  } catch {
    return false;
  }
};
