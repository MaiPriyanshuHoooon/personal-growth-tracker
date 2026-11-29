import { afterEach, describe, expect, it, vi } from "vitest";
import type { TrackCreate } from "@pgt/contracts";
import { ApiError, createTrack, getSession, listTracks, signIn, signOut, signUp, verifyTotp } from "./api";
import { json, problem, requestOf, sessionBody, trackJson } from "./fetch-stub.fixture";

const input: TrackCreate = { name: "Rust", template: "skill", color: "ember" };

const respondWith = (response: Response | Error) => {
  const fetchMock = vi.fn(() => (response instanceof Error ? Promise.reject(response) : Promise.resolve(response)));
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("api client requests", () => {
  it.each([
    ["getSession", () => getSession(), "GET", "/api/auth/get-session", undefined],
    ["signIn", () => signIn("priya@example.com", "pw-123456"), "POST", "/api/auth/sign-in/email", { email: "priya@example.com", password: "pw-123456" }],
    ["verifyTotp", () => verifyTotp("123456"), "POST", "/api/auth/two-factor/verify-totp", { code: "123456" }],
    ["signUp", () => signUp("Priya", "priya@example.com", "pw-123456"), "POST", "/api/auth/sign-up/email", { name: "Priya", email: "priya@example.com", password: "pw-123456" }],
    ["signOut", () => signOut(), "POST", "/api/auth/sign-out", "any"],
    ["listTracks", () => listTracks(), "GET", "/api/tracks", undefined],
    ["createTrack", () => createTrack(input), "POST", "/api/tracks", input],
  ] as const)("%s sends %s %s with cookies and JSON", async (_name, call, method, url, body) => {
    const fetchMock = respondWith(json(null));
    await Promise.resolve(call()).catch(() => undefined);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const request = requestOf(fetchMock.mock.calls[0] as unknown[]);
    expect(request).toMatchObject({ url, method, credentials: "include" });
    if (body === "any") return;
    expect(request.body).toEqual(body);
    if (body !== undefined) expect(request.contentType).toMatch(/^application\/json/);
  });
});

describe("signIn result mapping", () => {
  it.each([
    ["session", json({ token: "t", user: sessionBody.user }), { status: "ok" }],
    ["two-factor redirect", json({ twoFactorRedirect: true }), { status: "totp" }],
    ["wrong password", json({ code: "INVALID_EMAIL_OR_PASSWORD", message: "Invalid email or password" }, 401), { status: "error", message: "Incorrect email or password." }],
    ["unknown user", json({ code: "USER_NOT_FOUND", message: "User not found" }, 401), { status: "error", message: "Incorrect email or password." }],
    ["bad email", json({ code: "INVALID_EMAIL", message: "Invalid email" }, 400), { status: "error", message: "Incorrect email or password." }],
    ["rate limited", json({ message: "Too many requests" }, 429), { status: "error", message: expect.stringMatching(/too many/i) }],
    ["server error", problem(500, "Internal Server Error"), { status: "error", message: expect.stringMatching(/try again/i) }],
    ["network down", new TypeError("Failed to fetch"), { status: "error", message: expect.stringMatching(/connection/i) }],
  ])("%s", async (_label, response, expected) => {
    respondWith(response);
    await expect(signIn("priya@example.com", "pw-123456")).resolves.toEqual(expected);
  });
});

describe("verifyTotp result mapping", () => {
  it.each([
    ["accepted", json({ token: "t", user: sessionBody.user }), { status: "ok" }],
    ["wrong code", json({ code: "INVALID_CODE", message: "Invalid code" }, 401), { status: "error", message: expect.stringMatching(/code/i) }],
    ["rate limited", json({ message: "Too many requests" }, 429), { status: "error", message: expect.stringMatching(/too many/i) }],
    ["network down", new TypeError("Failed to fetch"), { status: "error", message: expect.stringMatching(/connection/i) }],
  ])("%s", async (_label, response, expected) => {
    respondWith(response);
    await expect(verifyTotp("123456")).resolves.toEqual(expected);
  });
});

describe("signUp result mapping", () => {
  it.each([
    ["created", json({ token: "t", user: sessionBody.user }), { status: "ok" }],
    ["email taken", json({ code: "USER_ALREADY_EXISTS", message: "User already exists" }, 422), { status: "error", message: expect.stringMatching(/.+/) }],
    ["weak password", json({ code: "PASSWORD_TOO_SHORT", message: "Password too short" }, 400), { status: "error", message: expect.stringMatching(/.+/) }],
    ["network down", new TypeError("Failed to fetch"), { status: "error", message: expect.stringMatching(/connection/i) }],
  ])("%s", async (_label, response, expected) => {
    respondWith(response);
    await expect(signUp("Priya", "priya@example.com", "pw-123456")).resolves.toEqual(expected);
  });
});

describe("getSession mapping", () => {
  it.each([
    ["signed in", json(sessionBody), expect.objectContaining({ user: expect.objectContaining({ id: "user-1", email: "priya@example.com" }) })],
    ["signed out", json(null), null],
    ["unauthorized", problem(401, "Unauthorized"), null],
  ])("%s", async (_label, response, expected) => {
    respondWith(response);
    await expect(getSession()).resolves.toEqual(expected);
  });
});

describe("tracks mapping", () => {
  it.each([
    ["one track", json([trackJson()]), 1],
    ["no tracks", json([]), 0],
  ])("listTracks parses %s", async (_label, response, count) => {
    respondWith(response);
    const tracks = await listTracks();
    expect(tracks).toHaveLength(count);
    tracks.forEach((t) => expect(t.createdAt).toBeInstanceOf(Date));
  });

  it("createTrack returns the parsed created track", async () => {
    respondWith(json(trackJson({ name: "Rust", template: "skill", color: "ember" }), 201));
    const track = await createTrack(input);
    expect(track).toMatchObject({ name: "Rust", template: "skill", color: "ember", parentId: null });
    expect(track.createdAt).toBeInstanceOf(Date);
  });

  it.each([
    ["listTracks signed out", () => listTracks(), problem(401, "Unauthorized"), 401, "Unauthorized"],
    ["listTracks server error", () => listTracks(), problem(500, "Internal Server Error"), 500, "Internal Server Error"],
    ["createTrack invalid body", () => createTrack(input), problem(400, "Bad Request"), 400, "Bad Request"],
    ["createTrack parent owned by another user", () => createTrack({ ...input, parentId: "22222222-2222-4222-8222-222222222222" }), problem(404, "Not Found"), 404, "Not Found"],
  ])("%s rejects with a typed ApiError", async (_label, call, response, status, title) => {
    respondWith(response);
    const error = await call().catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status, title });
  });

  it("listTracks rejects a malformed payload", async () => {
    respondWith(json([{ id: "nope" }]));
    await expect(listTracks()).rejects.toBeDefined();
  });
});
