import { afterEach, describe, expect, it, vi } from "vitest";
import { passkeysSupported } from "./passkey";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("passkeysSupported", () => {
  it.each([
    ["PublicKeyCredential present", class {}, true],
    ["PublicKeyCredential missing", undefined, false],
  ])("%s", (_label, publicKeyCredential, supported) => {
    vi.stubGlobal("PublicKeyCredential", publicKeyCredential);
    expect(passkeysSupported()).toBe(supported);
  });
});
