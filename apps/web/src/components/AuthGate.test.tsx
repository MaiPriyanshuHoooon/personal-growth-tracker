import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { AuthGate } from "./AuthGate";
import { json, never, problem, sessionBody, stubFetch } from "../lib/fetch-stub.fixture";

const sessionUrl = "GET /api/auth/get-session";
const app = <p>App shell</p>;

afterEach(() => {
  cleanup();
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
});
