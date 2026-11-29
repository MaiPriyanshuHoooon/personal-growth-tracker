import { Hono } from "hono";
import { secureHeaders } from "hono/secure-headers";
import type { HealthResponse } from "@pgt/contracts";

const problem = (status: number, title: string) =>
  new Response(JSON.stringify({ type: "about:blank", title, status }), {
    status,
    headers: { "content-type": "application/problem+json" },
  });

export const app = new Hono();

app.use(
  secureHeaders({
    xFrameOptions: "DENY",
    referrerPolicy: "strict-origin-when-cross-origin",
    crossOriginOpenerPolicy: "same-origin",
  }),
);

app.get("/healthz", (c) => c.json<HealthResponse>({ status: "ok" }));

app.notFound(() => problem(404, "Not Found"));

app.onError(() => problem(500, "Internal Server Error"));
