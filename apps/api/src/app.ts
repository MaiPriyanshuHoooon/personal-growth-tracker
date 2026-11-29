import { STATUS_CODES } from "node:http";
import { Hono } from "hono";
import { secureHeaders } from "hono/secure-headers";
import { HTTPException } from "hono/http-exception";
import type { HealthResponse } from "@pgt/contracts";

const problem = (status: number, title: string) =>
  new Response(JSON.stringify({ type: "about:blank", title, status }), {
    status,
    headers: { "content-type": "application/problem+json" },
  });

export const createApp = () => {
  const api = new Hono();

  api.use(
    secureHeaders({
      xFrameOptions: "DENY",
      referrerPolicy: "strict-origin-when-cross-origin",
      crossOriginOpenerPolicy: "same-origin",
      contentSecurityPolicy: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] },
    }),
  );

  api.get("/healthz", (c) => c.json<HealthResponse>({ status: "ok" }));

  api.notFound(() => problem(404, "Not Found"));

  api.onError((err) => {
    if (err instanceof HTTPException) return problem(err.status, STATUS_CODES[err.status] ?? "Error");
    console.error(err);
    return problem(500, "Internal Server Error");
  });

  return api;
};

export const app = createApp();
