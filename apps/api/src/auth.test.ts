import { describe, expect, it } from "vitest";
import * as OTPAuth from "otpauth";
import { PASSWORD, createTestApp, expectProblem } from "./http-client.fixture";

const sessionCookieOf = (res: Response) => res.headers.getSetCookie().find((cookie) => cookie.includes("session_token="));

describe("auth: sign-up sets a hardened session cookie", () => {
  it.each([
    ["http baseURL", "http://localhost:3000", "", false],
    ["https baseURL", "https://growth.example.test", "", true],
    ["https baseURL under /api", "https://growth.example.test", "/api", true],
  ])("%s", async (_label, baseURL, basePath, secure) => {
    const { client } = await createTestApp({ baseURL, basePath });
    const alice = client();
    const res = await alice.signUp("alice@example.com");
    expect(res.status).toBe(200);
    const cookie = sessionCookieOf(res);
    expect(cookie).toBeDefined();
    expect(cookie).toMatch(/;\s*HttpOnly/i);
    expect(cookie).toMatch(/;\s*SameSite=Lax/i);
    expect(/;\s*Secure/i.test(cookie!)).toBe(secure);
    expect((await alice.send("GET", "/tracks")).status).toBe(200);
  });
});

describe("auth: sign-in", () => {
  it("correct password sets a working session cookie", async () => {
    const { client, signedUp } = await createTestApp();
    await signedUp("alice@example.com");
    const device = client();
    const res = await device.signIn("alice@example.com");
    expect(res.status).toBe(200);
    expect(sessionCookieOf(res)).toBeDefined();
    expect((await device.send("GET", "/tracks")).status).toBe(200);
  });

  it.each([
    ["wrong password", "alice@example.com", "not the password at all"],
    ["unknown email", "nobody@example.com", PASSWORD],
  ])("%s returns 401 with the same generic error and no session", async (_label, email, password) => {
    const { client, signedUp } = await createTestApp();
    await signedUp("alice@example.com");
    const reference = await client().signIn("alice@example.com", "a different wrong password");
    const referenceBody = await reference.json();
    const device = client();
    const res = await device.signIn(email, password);
    const body = await res.json();
    expect(res.status).toBe(401);
    expect(body).toEqual(referenceBody);
    expect(JSON.stringify(body)).not.toMatch(/not found|no user|does not exist|unknown/i);
    expect(sessionCookieOf(res)).toBeUndefined();
    expect((await device.send("GET", "/tracks")).status).toBe(401);
  });

  it("repeated bad sign-ins from one client are rate limited with 429", async () => {
    const { client, signedUp } = await createTestApp();
    await signedUp("alice@example.com");
    const attacker = client();
    const statuses: number[] = [];
    for (let attempt = 0; attempt < 10; attempt += 1) {
      statuses.push((await attacker.signIn("alice@example.com", `guess-${attempt}-wrong`)).status);
    }
    expect(statuses[0]).toBe(401);
    expect(statuses).toContain(429);
    expect(statuses.slice(statuses.indexOf(429)).every((status) => status === 429)).toBe(true);
  });
});

describe("auth: sign-out", () => {
  it("clears the session cookie and revokes the session server-side", async () => {
    const { signedUp } = await createTestApp();
    const alice = await signedUp("alice@example.com");
    const stolenCookie = alice.cookieHeader();
    const res = await alice.send("POST", "/auth/sign-out", {});
    expect(res.status).toBe(200);
    expect(sessionCookieOf(res)).toMatch(/max-age=0/i);
    await expectProblem(await alice.send("GET", "/tracks"), 401);
    await expectProblem(await alice.send("GET", "/tracks", undefined, { cookie: stolenCookie }), 401);
  });
});

describe("auth: TOTP two-factor", () => {
  it("once enabled, sign-in requires a valid TOTP code before a session is issued", async () => {
    const { client, signedUp } = await createTestApp();
    const alice = await signedUp("alice@example.com");

    const enable = await alice.send("POST", "/auth/two-factor/enable", { password: PASSWORD });
    expect(enable.status).toBe(200);
    const { totpURI } = (await enable.json()) as { totpURI: string };
    const totp = OTPAuth.URI.parse(totpURI) as OTPAuth.TOTP;
    expect((await alice.send("POST", "/auth/two-factor/verify-totp", { code: totp.generate() })).status).toBe(200);

    const device = client();
    const firstFactor = await device.signIn("alice@example.com");
    expect(firstFactor.status).toBe(200);
    expect(await firstFactor.json()).toMatchObject({ twoFactorRedirect: true });
    await expectProblem(await device.send("GET", "/tracks"), 401);

    const wrongCode = String((Number(totp.generate()) + 1) % 1_000_000).padStart(6, "0");
    expect((await device.send("POST", "/auth/two-factor/verify-totp", { code: wrongCode })).status).toBe(401);
    await expectProblem(await device.send("GET", "/tracks"), 401);

    const secondFactor = await device.send("POST", "/auth/two-factor/verify-totp", { code: totp.generate() });
    expect(secondFactor.status).toBe(200);
    expect(sessionCookieOf(secondFactor)).toBeDefined();
    expect((await device.send("GET", "/tracks")).status).toBe(200);
  });
});
