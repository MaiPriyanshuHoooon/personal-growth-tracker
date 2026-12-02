import { useEffect, useRef, useState } from "react";
import type { Scene } from "../lib/theme";
import type { SceneSettings } from "./gating";
import { createFallbackRenderer as defaultFallback } from "./fallback2d";
import { createGlRenderer, supportsWebGL as defaultSupportsWebGL } from "./gl";
import { resolveScene } from "./registry";
import type { RenderOptions, SceneRenderer } from "./types";

const stillSeconds = 37;

type Props = {
  scene: Scene;
  settings: SceneSettings;
  createRenderer?: (canvas: HTMLCanvasElement, options: RenderOptions) => SceneRenderer;
  createFallbackRenderer?: (canvas: HTMLCanvasElement, options: RenderOptions) => SceneRenderer;
  supportsWebGL?: () => boolean;
};

const whenIdle = (task: () => void) => {
  if (typeof window.requestIdleCallback === "function") {
    const handle = window.requestIdleCallback(task);
    return () => window.cancelIdleCallback?.(handle);
  }
  const handle = window.setTimeout(task, 1);
  return () => window.clearTimeout(handle);
};

export const SceneLayer = ({
  scene,
  settings,
  createRenderer = createGlRenderer,
  createFallbackRenderer = defaultFallback,
  supportsWebGL = defaultSupportsWebGL,
}: Props) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [ready, setReady] = useState(false);
  const [lost, setLost] = useState(false);
  const world = resolveScene(scene, new Date());
  const { mode, density, speed, fps } = settings;

  useEffect(() => {
    if (!world || ready) return;
    return whenIdle(() => setReady(true));
  }, [world, ready]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!ready || !canvas || !world) return;
    const options: RenderOptions = { scene: world, density, speed, fps };
    const renderer = (lost || !supportsWebGL() ? createFallbackRenderer : createRenderer)(canvas, options);
    const onLost = () => setLost(true);
    canvas.addEventListener("webglcontextlost", onLost);
    const visible = () => document.visibilityState !== "hidden";
    const sync = () => (visible() ? renderer.start() : renderer.stop());
    if (mode === "still") renderer.renderFrame(stillSeconds);
    else {
      if (visible()) renderer.start();
      document.addEventListener("visibilitychange", sync);
    }
    return () => {
      canvas.removeEventListener("webglcontextlost", onLost);
      document.removeEventListener("visibilitychange", sync);
      renderer.stop();
      renderer.dispose();
    };
  }, [ready, lost, world, mode, density, speed, fps, createRenderer, createFallbackRenderer, supportsWebGL]);

  if (!world) return null;

  return (
    <div
      data-testid="scene-layer"
      data-scene={scene}
      data-scene-mode={mode}
      data-density={density}
      className="scene"
      style={{ background: `var(--scene-swatch-${world})` }}
      aria-hidden="true"
    >
      {ready && <canvas key={`${world}-${mode}-${density}-${speed}-${fps}-${lost}`} ref={canvasRef} aria-hidden="true" />}
      <div data-testid="scene-scrim" className="scene-scrim" aria-hidden="true" />
    </div>
  );
};
