import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { AuthGate } from "./AuthGate";
import { json, never, problem, sessionBody, stubFetch } from "../lib/fetch-stub.fixture";
import { SIGNED_IN_KEY } from "../lib/api";

const sessionUrl = "GET /api/auth/get-session";
const app = <p>App shell</p>;

afterEach(() => {
  cleanup();
  localStorage.removeItem(SIGNED_IN_KEY);
  vi.unstubAllGlobals();
});

describe("AuthGate", () => {
  it("shows a quiet loading skeleton while the session loads", () => {
    stubFetch({ [sessionUrl]: never });
    render(<AuthGate>{app}</AuthGate>);
    expect(screen.getByRole("status", { name: /loading/i })).toBeDefined();
    expect(screen.queryByText("App shell")).toBeNull();
    expect(screen.queryByRole("heading", { name: "Sign in" })).toBeNull();
  });

  it.each([
    ["no session", () => json(null), false],
    ["expired session", () => problem(401, "Unauthorized"), false],
    ["active session", () => json(sessionBody), true],
  ])("%s", async (_label, reply, signedIn) => {
    stubFetch({ [sessionUrl]: reply });
    render(<AuthGate>{app}</AuthGate>);
    if (signedIn) {
      expect(await screen.findByText("App shell")).toBeDefined();
      expect(screen.queryByRole("heading", { name: "Sign in" })).toBeNull();
    } else {
      expect(await screen.findByRole("heading", { name: "Sign in" })).toBeDefined();
      expect(screen.queryByText("App shell")).toBeNull();
    }
    expect(screen.queryByRole("status", { name: /loading/i })).toBeNull();
  });

  it("shows the app after a successful sign in", async () => {
    let signedIn = false;
    stubFetch({
      [sessionUrl]: () => json(signedIn ? sessionBody : null),
      "POST /api/auth/sign-in/email": () => {
        signedIn = true;
        return json({ token: "t", user: sessionBody.user });
      },
    });
    render(<AuthGate>{app}</AuthGate>);
    await screen.findByRole("heading", { name: "Sign in" });
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "priya@example.com" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "pw-123456" } });
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
    expect(await screen.findByText("App shell")).toBeDefined();
  });

  it("shows the app at once when this device was signed in", () => {
    localStorage.setItem(SIGNED_IN_KEY, "1");
    stubFetch({ [sessionUrl]: never });
    render(<AuthGate>{app}</AuthGate>);
    expect(screen.getByText("App shell")).toBeDefined();
    expect(screen.queryByRole("status", { name: /loading/i })).toBeNull();
  });

  it.each([
    ["no session", () => json(null), false, null],
    ["expired session", () => problem(401, "Unauthorized"), false, null],
    ["active session", () => json(sessionBody), true, "1"],
  ])("with a signed-in hint, %s settles the gate and the hint", async (_label, reply, signedIn, hint) => {
    localStorage.setItem(SIGNED_IN_KEY, "1");
    stubFetch({ [sessionUrl]: reply });
    render(<AuthGate>{app}</AuthGate>);
    if (signedIn) expect(await screen.findByText("App shell")).toBeDefined();
    else expect(await screen.findByRole("heading", { name: "Sign in" })).toBeDefined();
    expect(localStorage.getItem(SIGNED_IN_KEY)).toBe(hint);
  });

  it.each([
    ["a server error", () => problem(503, "Service Unavailable")],
    ["a network error", () => Promise.reject(new TypeError("offline"))],
  ])("with a signed-in hint, %s keeps the app and the hint", async (_label, reply) => {
    localStorage.setItem(SIGNED_IN_KEY, "1");
    stubFetch({ [sessionUrl]: reply });
    render(<AuthGate>{app}</AuthGate>);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(screen.getByText("App shell")).toBeDefined();
    expect(localStorage.getItem(SIGNED_IN_KEY)).toBe("1");
  });
});
