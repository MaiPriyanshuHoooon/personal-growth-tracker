import { useEffect, useRef, useState } from "react";
import type { Scene } from "../lib/theme";
import type { SceneMode } from "./gating";
import { createCanvasRenderer, type SceneRenderer } from "./canvasRenderer";
import { seasonFor } from "./season";

type Props = {
  scene: Scene;
  mode: SceneMode;
  createRenderer?: (canvas: HTMLCanvasElement, scene: Scene) => SceneRenderer;
};

const whenIdle = (task: () => void) => {
  if (typeof window.requestIdleCallback === "function") {
    const handle = window.requestIdleCallback(task);
    return () => window.cancelIdleCallback?.(handle);
  }
  const handle = window.setTimeout(task, 1);
  return () => window.clearTimeout(handle);
};

export const SceneLayer = ({ scene, mode, createRenderer = createCanvasRenderer }: Props) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [ready, setReady] = useState(false);
  const animated = mode === "animated" && scene !== "calm";
  const live = animated && ready;

  useEffect(() => {
    if (!animated) return;
    const cancel = whenIdle(() => setReady(true));
    return () => {
      cancel();
      setReady(false);
    };
  }, [animated]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!live || !canvas) return;
    const renderer = createRenderer(canvas, scene);
    const visible = () => document.visibilityState !== "hidden";
    const sync = () => (visible() ? renderer.start() : renderer.stop());
    if (visible()) renderer.start();
    document.addEventListener("visibilitychange", sync);
    return () => {
      document.removeEventListener("visibilitychange", sync);
      renderer.stop();
    };
  }, [live, scene, createRenderer]);

  if (scene === "calm") return null;
  const season = scene === "seasons" ? seasonFor(new Date()) : undefined;

  if (!animated) return <div data-testid="scene-static" data-scene={scene} data-season={season} className="scene" aria-hidden="true" />;

  return (
    <div data-scene={scene} data-season={season} className="scene" aria-hidden="true">
      {live && <canvas ref={canvasRef} aria-hidden="true" />}
    </div>
  );
};
