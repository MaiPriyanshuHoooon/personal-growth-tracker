import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render } from "@testing-library/react";
import { SceneLayer } from "./SceneLayer";

const animatedScenes = ["seasons", "cosmos", "aurora", "ocean"] as const;

let idle: (() => void)[] = [];

const stubRenderer = () => {
  const renderer = { start: vi.fn(), stop: vi.fn() };
  const createRenderer = vi.fn(() => renderer);
  return { renderer, createRenderer };
};

const runIdle = () =>
  act(() => {
    idle.splice(0).forEach((callback) => callback());
  });

const setVisibility = (state: DocumentVisibilityState) =>
  act(() => {
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => state });
    document.dispatchEvent(new Event("visibilitychange"));
  });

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
  it.each(["animated", "static"] as const)("renders nothing for calm when %s", (mode) => {
    const { createRenderer } = stubRenderer();
    const { container } = render(<SceneLayer scene="calm" mode={mode} createRenderer={createRenderer} />);
    runIdle();
    expect(container.querySelector("canvas")).toBeNull();
    expect(container.querySelector("[data-testid='scene-static']")).toBeNull();
    expect(createRenderer).not.toHaveBeenCalled();
  });

  it.each(animatedScenes)("defers the %s canvas until after first paint", (scene) => {
    const { renderer, createRenderer } = stubRenderer();
    const { container } = render(<SceneLayer scene={scene} mode="animated" createRenderer={createRenderer} />);
    expect(container.querySelector("canvas")).toBeNull();
    expect(createRenderer).not.toHaveBeenCalled();
    runIdle();
    const canvas = container.querySelector("canvas");
    expect(canvas?.getAttribute("aria-hidden")).toBe("true");
    expect(createRenderer).toHaveBeenCalledWith(canvas, scene);
    expect(renderer.start).toHaveBeenCalledTimes(1);
  });

  it("falls back to setTimeout when requestIdleCallback is missing", () => {
    vi.unstubAllGlobals();
    vi.stubGlobal("requestIdleCallback", undefined);
    vi.useFakeTimers();
    const { renderer, createRenderer } = stubRenderer();
    const { container } = render(<SceneLayer scene="cosmos" mode="animated" createRenderer={createRenderer} />);
    expect(container.querySelector("canvas")).toBeNull();
    act(() => {
      vi.runAllTimers();
    });
    expect(container.querySelector("canvas")?.getAttribute("aria-hidden")).toBe("true");
    expect(renderer.start).toHaveBeenCalledTimes(1);
  });

  it.each(animatedScenes)("renders a static %s painting and no canvas when gated static", (scene) => {
    const { createRenderer } = stubRenderer();
    const { container } = render(<SceneLayer scene={scene} mode="static" createRenderer={createRenderer} />);
    runIdle();
    const fallback = container.querySelector("[data-testid='scene-static']");
    expect(fallback?.getAttribute("aria-hidden")).toBe("true");
    expect(fallback?.getAttribute("data-scene")).toBe(scene);
    expect(container.querySelector("canvas")).toBeNull();
    expect(createRenderer).not.toHaveBeenCalled();
  });

  it("stops the loop while the tab is hidden and resumes when visible", () => {
    const { renderer, createRenderer } = stubRenderer();
    render(<SceneLayer scene="ocean" mode="animated" createRenderer={createRenderer} />);
    runIdle();
    expect(renderer.start).toHaveBeenCalledTimes(1);
    setVisibility("hidden");
    expect(renderer.stop).toHaveBeenCalledTimes(1);
    setVisibility("visible");
    expect(renderer.start).toHaveBeenCalledTimes(2);
  });

  it("stops the loop on unmount", () => {
    const { renderer, createRenderer } = stubRenderer();
    const { unmount } = render(<SceneLayer scene="aurora" mode="animated" createRenderer={createRenderer} />);
    runIdle();
    unmount();
    expect(renderer.stop).toHaveBeenCalled();
  });

  it.each([
    ["switching to calm", { scene: "calm", mode: "animated" }],
    ["gating turning static", { scene: "cosmos", mode: "static" }],
  ] as const)("stops the loop and drops the canvas when %s", (_name, next) => {
    const { renderer, createRenderer } = stubRenderer();
    const { container, rerender } = render(<SceneLayer scene="cosmos" mode="animated" createRenderer={createRenderer} />);
    runIdle();
    rerender(<SceneLayer scene={next.scene} mode={next.mode} createRenderer={createRenderer} />);
    runIdle();
    expect(renderer.stop).toHaveBeenCalled();
    expect(container.querySelector("canvas")).toBeNull();
  });

  it("never starts when hidden before first paint completes", () => {
    const { renderer, createRenderer } = stubRenderer();
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "hidden" });
    render(<SceneLayer scene="seasons" mode="animated" createRenderer={createRenderer} />);
    runIdle();
    expect(renderer.start).not.toHaveBeenCalled();
    setVisibility("visible");
    expect(renderer.start).toHaveBeenCalledTimes(1);
  });
});
