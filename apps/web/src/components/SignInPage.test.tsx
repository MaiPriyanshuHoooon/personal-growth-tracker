import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { SignInPage } from "./SignInPage";
import { callsTo, json, never, sessionBody, stubFetch } from "../lib/fetch-stub.fixture";
import { passkeysSupported, signInWithPasskey } from "../lib/passkey";

vi.mock("../lib/passkey", () => ({
  passkeysSupported: vi.fn(() => false),
  listPasskeys: vi.fn(),
  addPasskey: vi.fn(),
  deletePasskey: vi.fn(),
  signInWithPasskey: vi.fn(),
}));

const generic = "Incorrect email or password.";
const signInUrl = "/api/auth/sign-in/email";
const signUpUrl = "/api/auth/sign-up/email";
const totpUrl = "/api/auth/two-factor/verify-totp";

const fill = (label: string | RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const submitSignIn = () => {
  fill("Email", "priya@example.com");
  fill("Password", "pw-123456");
  fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
};
const liveRegionOf = (el: HTMLElement) => el.closest<HTMLElement>('[aria-live], [role="alert"], [role="status"]');

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.mocked(passkeysSupported).mockReset().mockReturnValue(false);
  vi.mocked(signInWithPasskey).mockReset();
});

const passkeyButton = () => screen.queryByRole("button", { name: "Sign in with a passkey" });
const supportPasskeys = () => {
  vi.stubGlobal("PublicKeyCredential", class {});
  vi.mocked(passkeysSupported).mockReturnValue(true);
};

describe("SignInPage", () => {
  it.each([
    ["sign in", [], ["Email", "Password"], ["Name"], "current-password", "Sign in"],
    ["create account", ["Create account"], ["Name", "Email", "Password"], [], "new-password", "Create account"],
  ])("%s mode labels its fields and offers a submit", (_mode, toggles, present, absent, passwordAutocomplete, submit) => {
    stubFetch({});
    render(<SignInPage onSignedIn={vi.fn()} />);
    toggles.forEach((name) => fireEvent.click(screen.getByRole("button", { name })));
    present.forEach((label) => expect((screen.getByLabelText(label) as HTMLInputElement).required).toBe(true));
    absent.forEach((label) => expect(screen.queryByLabelText(label)).toBeNull());
    expect(screen.getByLabelText("Email").getAttribute("type")).toBe("email");
    expect(screen.getByLabelText("Password").getAttribute("type")).toBe("password");
    expect(screen.getByLabelText("Password").getAttribute("autocomplete")).toBe(passwordAutocomplete);
    expect((screen.getByRole("button", { name: submit }) as HTMLButtonElement).type).toBe("submit");
  });

  it.each([
    ["sign in", []],
    ["create account", ["Create account"]],
  ])("%s mode: the eye button shows and hides the password", (_mode, toggles) => {
    stubFetch({});
    render(<SignInPage onSignedIn={vi.fn()} />);
    toggles.forEach((name) => fireEvent.click(screen.getByRole("button", { name })));
    fill("Password", "pw-123456");
    const eye = screen.getByRole("button", { name: "Show password" });
    expect(eye.getAttribute("type")).toBe("button");
    expect(eye.getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(eye);
    expect(screen.getByLabelText("Password").getAttribute("type")).toBe("text");
    expect(screen.getByRole("button", { name: "Hide password" }).getAttribute("aria-pressed")).toBe("true");
    expect((screen.getByLabelText("Password") as HTMLInputElement).value).toBe("pw-123456");
    fireEvent.click(screen.getByRole("button", { name: "Hide password" }));
    expect(screen.getByLabelText("Password").getAttribute("type")).toBe("password");
  });

  it("showing the password does not submit the form", () => {
    const fetchMock = stubFetch({});
    render(<SignInPage onSignedIn={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Show password" }));
    expect(callsTo(fetchMock, "POST", signInUrl)).toHaveLength(0);
  });

  it("shows a Sign in heading", () => {
    stubFetch({});
    render(<SignInPage onSignedIn={vi.fn()} />);
    expect(screen.getByRole("heading", { name: "Sign in" })).toBeDefined();
  });

  it("signs in with valid credentials and calls onSignedIn", async () => {
    const fetchMock = stubFetch({ [`POST ${signInUrl}`]: () => json({ token: "t", user: sessionBody.user }) });
    const onSignedIn = vi.fn();
    render(<SignInPage onSignedIn={onSignedIn} />);
    submitSignIn();
    await waitFor(() => expect(onSignedIn).toHaveBeenCalledTimes(1));
    expect(callsTo(fetchMock, "POST", signInUrl)[0]?.body).toEqual({ email: "priya@example.com", password: "pw-123456" });
    expect(screen.queryByText(generic)).toBeNull();
  });

  it.each([
    ["wrong password", 401, { code: "INVALID_EMAIL_OR_PASSWORD", message: "Invalid email or password" }],
    ["unknown email", 401, { code: "USER_NOT_FOUND", message: "User not found" }],
    ["malformed email", 400, { code: "INVALID_EMAIL", message: "Invalid email" }],
  ])("%s shows one generic error in a live region and focuses it", async (_label, status, body) => {
    stubFetch({ [`POST ${signInUrl}`]: () => json(body, status) });
    const onSignedIn = vi.fn();
    render(<SignInPage onSignedIn={onSignedIn} />);
    submitSignIn();
    await screen.findByText(generic);
    submitSignIn();
    await waitFor(() => expect(screen.getAllByText(generic)).toHaveLength(1));
    const region = liveRegionOf(screen.getByText(generic));
    expect(region).not.toBeNull();
    await waitFor(() => expect(region?.contains(document.activeElement)).toBe(true));
    expect(screen.queryByText(body.message)).toBeNull();
    expect(onSignedIn).not.toHaveBeenCalled();
  });

  it("disables the submit while the request is in flight", async () => {
    stubFetch({ [`POST ${signInUrl}`]: never });
    render(<SignInPage onSignedIn={vi.fn()} />);
    submitSignIn();
    await waitFor(() => expect((screen.getByRole("button", { name: /sign/i }) as HTMLButtonElement).disabled).toBe(true));
  });

  it("creates an account and calls onSignedIn", async () => {
    const fetchMock = stubFetch({ [`POST ${signUpUrl}`]: () => json({ token: "t", user: sessionBody.user }) });
    const onSignedIn = vi.fn();
    render(<SignInPage onSignedIn={onSignedIn} />);
    fireEvent.click(screen.getByRole("button", { name: "Create account" }));
    fill("Name", "Priya");
    fill("Email", "priya@example.com");
    fill("Password", "pw-123456");
    fireEvent.click(screen.getByRole("button", { name: "Create account" }));
    await waitFor(() => expect(onSignedIn).toHaveBeenCalledTimes(1));
    expect(callsTo(fetchMock, "POST", signUpUrl)[0]?.body).toEqual({ name: "Priya", email: "priya@example.com", password: "pw-123456" });
  });

  it("returns from create account to sign in", () => {
    stubFetch({});
    render(<SignInPage onSignedIn={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Create account" }));
    fireEvent.click(screen.getByRole("button", { name: "Sign in instead" }));
    expect(screen.queryByLabelText("Name")).toBeNull();
    expect(screen.getByRole("button", { name: "Sign in" })).toBeDefined();
  });

  it("when two-factor is on, moves focus to a 6-digit one-time code field", async () => {
    stubFetch({ [`POST ${signInUrl}`]: () => json({ twoFactorRedirect: true }) });
    const onSignedIn = vi.fn();
    render(<SignInPage onSignedIn={onSignedIn} />);
    submitSignIn();
    const code = await screen.findByLabelText(/code/i);
    expect(code.getAttribute("inputmode")).toBe("numeric");
    expect(code.getAttribute("autocomplete")).toBe("one-time-code");
    await waitFor(() => expect(document.activeElement).toBe(code));
    expect(onSignedIn).not.toHaveBeenCalled();
  });

  it.each([
    ["accepted code", "123456", () => json({ token: "t", user: sessionBody.user }), 1, null],
    ["rejected code", "654321", () => json({ code: "INVALID_CODE", message: "Invalid code" }, 401), 1, /code/i],
    ["too short", "12345", () => json({ token: "t", user: sessionBody.user }), 0, /6/],
    ["not digits", "12ab56", () => json({ token: "t", user: sessionBody.user }), 0, /6/],
  ])("code step: %s", async (_label, value, reply, verifyCalls, errorText) => {
    const fetchMock = stubFetch({
      [`POST ${signInUrl}`]: () => json({ twoFactorRedirect: true }),
      [`POST ${totpUrl}`]: reply,
    });
    const onSignedIn = vi.fn();
    render(<SignInPage onSignedIn={onSignedIn} />);
    submitSignIn();
    fireEvent.change(await screen.findByLabelText(/code/i), { target: { value } });
    fireEvent.click(screen.getByRole("button", { name: "Verify" }));
    if (errorText) {
      const region = liveRegionOf(await screen.findByText(errorText, { selector: '[aria-live] *, [aria-live], [role="alert"], [role="alert"] *' }));
      expect(region).not.toBeNull();
      expect(onSignedIn).not.toHaveBeenCalled();
    } else {
      await waitFor(() => expect(onSignedIn).toHaveBeenCalledTimes(1));
    }
    const calls = callsTo(fetchMock, "POST", totpUrl);
    expect(calls).toHaveLength(verifyCalls);
    if (verifyCalls) expect(calls[0]?.body).toMatchObject({ code: value });
  });

  it.each([
    ["supported", true, 1],
    ["unsupported", false, 0],
  ])("passkey sign-in button when passkeys are %s", (_label, supported, count) => {
    stubFetch({});
    if (supported) supportPasskeys();
    else vi.stubGlobal("PublicKeyCredential", undefined);
    render(<SignInPage onSignedIn={vi.fn()} />);
    expect(screen.queryAllByRole("button", { name: "Sign in with a passkey" })).toHaveLength(count);
  });

  it("signs in with a passkey and calls onSignedIn without a password request", async () => {
    const fetchMock = stubFetch({});
    supportPasskeys();
    vi.mocked(signInWithPasskey).mockResolvedValue({ status: "ok" });
    const onSignedIn = vi.fn();
    render(<SignInPage onSignedIn={onSignedIn} />);
    fireEvent.click(passkeyButton()!);
    await waitFor(() => expect(onSignedIn).toHaveBeenCalledTimes(1));
    expect(signInWithPasskey).toHaveBeenCalled();
    expect(callsTo(fetchMock, "POST", signInUrl)).toHaveLength(0);
  });

  it.each([
    ["the client reports an error", () => vi.mocked(signInWithPasskey).mockResolvedValue({ status: "error", message: "Passkey sign-in failed." })],
    ["the client throws", () => vi.mocked(signInWithPasskey).mockRejectedValue(new Error("NotAllowedError"))],
  ])("passkey sign-in failure when %s shows an error in a live region", async (_label, arrange) => {
    stubFetch({});
    supportPasskeys();
    arrange();
    const onSignedIn = vi.fn();
    render(<SignInPage onSignedIn={onSignedIn} />);
    fireEvent.click(passkeyButton()!);
    const message = await screen.findByText(/passkey/i, { selector: '[aria-live] *, [role="alert"], [role="alert"] *' });
    expect(liveRegionOf(message)).not.toBeNull();
    expect(onSignedIn).not.toHaveBeenCalled();
  });
});
