import { afterEach, describe, expect, it, vi } from "vitest";
import { registerServiceWorker } from "./sw-register";

const stubServiceWorker = (register: ReturnType<typeof vi.fn>) =>
  Object.defineProperty(navigator, "serviceWorker", { value: { register }, configurable: true });

afterEach(() => {
  Reflect.deleteProperty(navigator, "serviceWorker");
});

describe("registerServiceWorker", () => {
  it.each([
    ["production", true, 1],
    ["development", false, 0],
  ])("in %s (PROD %s) registers /sw.js %i time(s)", async (_label, PROD, times) => {
    const register = vi.fn(async (script: string) => ({ scope: script }));
    stubServiceWorker(register);
    await registerServiceWorker({ PROD });
    expect(register).toHaveBeenCalledTimes(times);
    if (times) expect(register.mock.calls[0]?.[0]).toBe("/sw.js");
  });

  it("does nothing when the browser has no service worker support", async () => {
    expect("serviceWorker" in navigator).toBe(false);
    await expect(registerServiceWorker({ PROD: true })).resolves.toBeUndefined();
  });

  it("swallows a failed registration", async () => {
    const register = vi.fn(async () => {
      throw new Error("SecurityError");
    });
    stubServiceWorker(register);
    await expect(registerServiceWorker({ PROD: true })).resolves.toBeUndefined();
    expect(register).toHaveBeenCalledTimes(1);
  });
});
