import { expect } from "vitest";
import { createApp } from "./app.js";
import { createTestDb } from "./db/test-db.js";
import type { AgentsClient } from "./modules/interview/index.js";

export const AUTH_SECRET = "test-only-auth-secret-0123456789abcdef";
export const PASSWORD = "correct horse battery staple";

let clientCount = 0;

const nextIp = () => {
  clientCount += 1;
  return `10.${(clientCount >> 16) & 255}.${(clientCount >> 8) & 255}.${clientCount & 255}`;
};

export const createTestApp = async ({
  baseURL = "http://localhost:3000",
  basePath = "",
  now,
  agents,
  aiLimits,
  canSignUp = () => true,
}: {
  baseURL?: string;
  basePath?: string;
  now?: () => Date;
  agents?: AgentsClient;
  aiLimits?: { requests: number; tokens: number };
  canSignUp?: (email: string) => boolean;
} = {}) => {
  const db = await createTestDb();
  const app = createApp({
    basePath,
    db,
    authSecret: AUTH_SECRET,
    baseURL,
    canSignUp,
    ...(now ? { now } : {}),
    ...(agents ? { agents } : {}),
    ...(aiLimits ? { aiLimits } : {}),
  });

  const client = () => {
    const ip = nextIp();
    const jar = new Map<string, string>();
    const cookieHeader = () => [...jar].map(([name, value]) => `${name}=${value}`).join("; ");

    const send = async (method: string, path: string, body?: unknown, extraHeaders: Record<string, string> = {}) => {
      const headers: Record<string, string> = { origin: baseURL, "x-forwarded-for": ip };
      if (jar.size) headers.cookie = cookieHeader();
      if (body !== undefined) headers["content-type"] = "application/json";
      const init: RequestInit = { method, headers: { ...headers, ...extraHeaders } };
      if (body !== undefined) init.body = typeof body === "string" ? body : JSON.stringify(body);
      const res = await app.request(`${baseURL}${basePath}${path}`, init);
      for (const raw of res.headers.getSetCookie()) {
        const [pair = "", ...attributes] = raw.split(";");
        const separator = pair.indexOf("=");
        const name = pair.slice(0, separator).trim();
        const value = pair.slice(separator + 1).trim();
        const expired = !value || attributes.some((attribute) => /^\s*max-age=0\s*$/i.test(attribute));
        if (expired) jar.delete(name);
        else jar.set(name, value);
      }
      return res;
    };

    const signUp = (email: string, password = PASSWORD) =>
      send("POST", "/auth/sign-up/email", { name: email.split("@")[0], email, password });
    const signIn = (email: string, password = PASSWORD) => send("POST", "/auth/sign-in/email", { email, password });

    return { send, signUp, signIn, jar, cookieHeader };
  };

  const signedUp = async (email: string) => {
    const user = client();
    const res = await user.signUp(email);
    if (res.status !== 200) throw new Error(`sign-up failed with ${res.status}`);
    return user;
  };

  return { app, db, client, signedUp };
};

export type TestClient = ReturnType<Awaited<ReturnType<typeof createTestApp>>["client"]>;

export const expectProblem = async (res: Response, status: number) => {
  expect(res.status).toBe(status);
  expect(res.headers.get("content-type")).toContain("application/problem+json");
  const body = await res.json();
  expect(body).toMatchObject({ status, title: expect.any(String) });
  expect(body).not.toHaveProperty("stack");
  return body;
};
