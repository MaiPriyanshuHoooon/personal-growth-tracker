import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render } from "@testing-library/react";
import { SceneLayer } from "./SceneLayer";
import type { Scene } from "../lib/theme";

const worlds = ["seasonal", "winter", "autumn", "spring", "monsoon", "ocean", "aurora", "cosmos"] as const;
const full = { mode: "animated", density: 1, speed: 1, fps: 30 } as const;
const reduced = { mode: "animated", density: 0.4, speed: 0.5, fps: 24 } as const;
const still = { mode: "still", density: 1, speed: 0, fps: 0 } as const;
type Settings = typeof full | typeof reduced | typeof still;

let idle: (() => void)[] = [];

const stubRenderer = () => {
  const renderer = { start: vi.fn(), stop: vi.fn(), renderFrame: vi.fn(), dispose: vi.fn() };
  const create = vi.fn(() => renderer);
  return { renderer, create };
};

const stubFactories = () => {
  const gl = stubRenderer();
  const fallback = stubRenderer();
  return { gl, fallback, props: { createRenderer: gl.create, createFallbackRenderer: fallback.create, supportsWebGL: () => true } };
};

const show = (scene: Scene, settings: Settings, props: ReturnType<typeof stubFactories>["props"]) => (
  <SceneLayer scene={scene} settings={settings} {...props} />
);

const runIdle = () =>
  act(() => {
    idle.splice(0).forEach((callback) => callback());
  });

const setVisibility = (state: DocumentVisibilityState) =>
  act(() => {
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => state });
    document.dispatchEvent(new Event("visibilitychange"));
  });

const layer = (container: HTMLElement) => container.querySelector("[data-testid='scene-layer']");
const scrim = (container: HTMLElement) => container.querySelector("[data-testid='scene-scrim']");

beforeEach(() => {
  idle = [];
  vi.stubGlobal("requestIdleCallback", (callback: () => void) => idle.push(callback));
  vi.stubGlobal("cancelIdleCallback", () => undefined);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.useRealTimers();
  Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "visible" });
});

describe("SceneLayer", () => {
  it.each([full, reduced, still])("renders nothing for calm with %j", (settings) => {
    const { gl, fallback, props } = stubFactories();
    const { container } = render(show("calm", settings, props));
    runIdle();
    expect(container.querySelector("canvas")).toBeNull();
    expect(layer(container)).toBeNull();
    expect(scrim(container)).toBeNull();
    expect(gl.create).not.toHaveBeenCalled();
    expect(fallback.create).not.toHaveBeenCalled();
  });

  it.each(worlds)("defers the %s canvas until after first paint", (scene) => {
    const { gl, props } = stubFactories();
    const { container } = render(show(scene, full, props));
    expect(container.querySelector("canvas")).toBeNull();
    expect(gl.create).not.toHaveBeenCalled();
    runIdle();
    const canvas = container.querySelector("canvas");
    expect(canvas?.getAttribute("aria-hidden")).toBe("true");
    expect(gl.create).toHaveBeenCalledWith(canvas, expect.objectContaining({ density: 1, speed: 1, fps: 30 }));
    expect(gl.renderer.start).toHaveBeenCalledTimes(1);
  });

  it("falls back to setTimeout when requestIdleCallback is missing", () => {
    vi.unstubAllGlobals();
    vi.stubGlobal("requestIdleCallback", undefined);
    vi.useFakeTimers();
    const { gl, props } = stubFactories();
    const { container } = render(show("cosmos", full, props));
    expect(container.querySelector("canvas")).toBeNull();
    act(() => {
      vi.runAllTimers();
    });
    expect(container.querySelector("canvas")?.getAttribute("aria-hidden")).toBe("true");
    expect(gl.renderer.start).toHaveBeenCalledTimes(1);
  });

  it.each(worlds.flatMap((scene) => [[scene, full], [scene, reduced], [scene, still]] as const))(
    "shows the scrim and layer attributes for %s with %j",
    (scene, settings) => {
      const { props } = stubFactories();
      const { container } = render(show(scene, settings, props));
      runIdle();
      expect(scrim(container)?.getAttribute("aria-hidden")).toBe("true");
      expect(layer(container)?.getAttribute("aria-hidden")).toBe("true");
      expect(layer(container)?.getAttribute("data-scene")).toBe(scene);
      expect(layer(container)?.getAttribute("data-scene-mode")).toBe(settings.mode);
      expect(layer(container)?.getAttribute("data-density")).toBe(String(settings.density));
    },
  );

  it.each([
    ["winter", "winter"],
    ["ocean", "ocean"],
    ["cosmos", "cosmos"],
  ] as const)("passes the %s world and reduced settings to the renderer", (scene, world) => {
    const { gl, props } = stubFactories();
    render(show(scene, reduced, props));
    runIdle();
    expect(gl.create).toHaveBeenCalledWith(expect.any(HTMLCanvasElement), { scene: world, density: 0.4, speed: 0.5, fps: 24 });
  });

  it.each([
    ["2026-12-02T06:00:00Z", "winter"],
    ["2026-03-15T06:00:00Z", "spring"],
    ["2026-07-15T06:00:00Z", "monsoon"],
    ["2026-10-15T06:00:00Z", "autumn"],
  ] as const)("seasonal on %s renders the %s world", (instant, world) => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(instant));
    const { gl, props } = stubFactories();
    render(show("seasonal", full, props));
    runIdle();
    expect(gl.create).toHaveBeenCalledWith(expect.any(HTMLCanvasElement), expect.objectContaining({ scene: world }));
  });

  it.each([full, still])("uses the 2D fallback when WebGL is unavailable with %j", (settings) => {
    const { gl, fallback, props } = stubFactories();
    const { container } = render(show("aurora", settings, { ...props, supportsWebGL: () => false }));
    runIdle();
    expect(gl.create).not.toHaveBeenCalled();
    expect(fallback.create).toHaveBeenCalledWith(container.querySelector("canvas"), expect.objectContaining({ scene: "aurora" }));
  });

  it("switches to the 2D fallback when the WebGL context is lost", () => {
    const { gl, fallback, props } = stubFactories();
    const { container } = render(show("ocean", full, props));
    runIdle();
    act(() => {
      container.querySelector("canvas")?.dispatchEvent(new Event("webglcontextlost"));
    });
    expect(gl.renderer.dispose).toHaveBeenCalled();
    expect(fallback.create).toHaveBeenCalledWith(expect.any(HTMLCanvasElement), expect.objectContaining({ scene: "ocean" }));
    expect(fallback.renderer.start).toHaveBeenCalledTimes(1);
    expect(container.querySelector("canvas")).not.toBeNull();
  });

  it.each(worlds)("still %s draws exactly one frame at 37 s and never loops", (scene) => {
    const { gl, props } = stubFactories();
    const { container } = render(show(scene, still, props));
    runIdle();
    expect(container.querySelector("canvas")?.getAttribute("aria-hidden")).toBe("true");
    expect(gl.renderer.renderFrame).toHaveBeenCalledTimes(1);
    expect(gl.renderer.renderFrame).toHaveBeenCalledWith(37);
    expect(gl.renderer.start).not.toHaveBeenCalled();
    setVisibility("hidden");
    setVisibility("visible");
    expect(gl.renderer.start).not.toHaveBeenCalled();
    expect(gl.renderer.renderFrame).toHaveBeenCalledTimes(1);
  });

  it("stops the loop while the tab is hidden and resumes when visible", () => {
    const { gl, props } = stubFactories();
    render(show("ocean", full, props));
    runIdle();
    expect(gl.renderer.start).toHaveBeenCalledTimes(1);
    setVisibility("hidden");
    expect(gl.renderer.stop).toHaveBeenCalledTimes(1);
    setVisibility("visible");
    expect(gl.renderer.start).toHaveBeenCalledTimes(2);
  });

  it("stops and disposes the renderer on unmount", () => {
    const { gl, props } = stubFactories();
    const { unmount } = render(show("aurora", full, props));
    runIdle();
    unmount();
    expect(gl.renderer.stop).toHaveBeenCalled();
    expect(gl.renderer.dispose).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["cosmos", "ocean"],
    ["winter", "autumn"],
    ["seasonal", "aurora"],
  ] as const)("changing %s to %s disposes the old renderer and creates a new one", (first, next) => {
    const { gl, props } = stubFactories();
    const { rerender } = render(show(first, full, props));
    runIdle();
    rerender(show(next, full, props));
    runIdle();
    expect(gl.renderer.dispose).toHaveBeenCalledTimes(1);
    expect(gl.create).toHaveBeenCalledTimes(2);
    expect(gl.create).toHaveBeenLastCalledWith(expect.any(HTMLCanvasElement), expect.objectContaining({ scene: next }));
  });

  it("switching to calm disposes the renderer and drops the canvas and scrim", () => {
    const { gl, props } = stubFactories();
    const { container, rerender } = render(show("cosmos", full, props));
    runIdle();
    rerender(show("calm", full, props));
    runIdle();
    expect(gl.renderer.stop).toHaveBeenCalled();
    expect(gl.renderer.dispose).toHaveBeenCalledTimes(1);
    expect(container.querySelector("canvas")).toBeNull();
    expect(scrim(container)).toBeNull();
  });

  it("gating turning still stops the loop and keeps one still frame on screen", () => {
    const { gl, props } = stubFactories();
    const { container, rerender } = render(show("cosmos", full, props));
    runIdle();
    rerender(show("cosmos", still, props));
    runIdle();
    expect(gl.renderer.stop).toHaveBeenCalled();
    expect(gl.renderer.renderFrame).toHaveBeenLastCalledWith(37);
    expect(container.querySelector("canvas")).not.toBeNull();
    expect(scrim(container)).not.toBeNull();
  });

  it("never starts when hidden before first paint completes", () => {
    const { gl, props } = stubFactories();
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "hidden" });
    render(show("seasonal", full, props));
    runIdle();
    expect(gl.renderer.start).not.toHaveBeenCalled();
    setVisibility("visible");
    expect(gl.renderer.start).toHaveBeenCalledTimes(1);
  });
});
