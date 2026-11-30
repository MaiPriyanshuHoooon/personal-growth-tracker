import { timingSafeEqual } from "node:crypto";
import { STATUS_CODES } from "node:http";
import { Hono } from "hono";
import { secureHeaders } from "hono/secure-headers";
import { createMiddleware } from "hono/factory";
import { HTTPException } from "hono/http-exception";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { twoFactor } from "better-auth/plugins";
import { z } from "zod";
import { ApiEnv, RescheduleRequest, type HealthResponse } from "@pgt/contracts";
import { getDb } from "./db/client.js";
import * as schema from "./db/schema.js";
import { createTracksService } from "./modules/tracks/index.js";
import { createTasksService, DayFullError, istToday } from "./modules/tasks/index.js";
import { createPlanningService } from "./modules/planning/index.js";
import { createRevisionService } from "./modules/revision/index.js";
import type { Db } from "./modules/tracks/repo.js";

const problem = (status: number, title: string) =>
  new Response(JSON.stringify({ type: "about:blank", title, status }), {
    status,
    headers: { "content-type": "application/problem+json" },
  });

type AppOptions = { basePath?: string; db?: Db; now?: () => Date; authSecret?: string; baseURL?: string };

const buildServices = (basePath: string, options: AppOptions) => {
  const env = ApiEnv.parse(process.env);
  const secret = options.authSecret ?? env.BETTER_AUTH_SECRET;
  const baseURL = options.baseURL ?? env.BETTER_AUTH_URL;
  if (!secret || !baseURL) throw new Error("BETTER_AUTH_SECRET and BETTER_AUTH_URL are required");
  const db = options.db ?? getDb();
  const auth = betterAuth({
    database: drizzleAdapter(db, {
      provider: "pg",
      schema: {
        user: schema.users,
        session: schema.session,
        account: schema.account,
        verification: schema.verification,
        twoFactor: schema.twoFactor,
        rateLimit: schema.rateLimit,
      },
    }),
    secret,
    baseURL,
    basePath: `${basePath}/auth`,
    trustedOrigins: [baseURL],
    emailAndPassword: { enabled: true },
    rateLimit: { enabled: true, storage: "database" },
    plugins: [twoFactor()],
  });
  const clock = { now: options.now ?? (() => new Date()) };
  return { auth, clock, tracks: createTracksService(db), tasks: createTasksService(db, clock), planning: createPlanningService(db), revision: createRevisionService(db, clock) };
};

const readJson = (request: Request) => request.json().catch(() => undefined);

export const createApp = (options: AppOptions = {}) => {
  const basePath = options.basePath ?? "";
  const api = new Hono<{ Variables: { userId: string } }>().basePath(basePath);
  let services: ReturnType<typeof buildServices> | undefined;
  const getServices = () => (services ??= buildServices(basePath, options));

  api.use(
    secureHeaders({
      xFrameOptions: "DENY",
      referrerPolicy: "strict-origin-when-cross-origin",
      crossOriginOpenerPolicy: "same-origin",
      contentSecurityPolicy: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] },
    }),
  );

  api.get("/healthz", (c) => c.json<HealthResponse>({ status: "ok" }));

  api.get("/cron/daily", (c) => {
    const secret = process.env.CRON_SECRET;
    if (!secret || secret.length < 32) return problem(401, "Unauthorized");
    const expected = Buffer.from(`Bearer ${secret}`);
    const actual = Buffer.from(c.req.header("authorization") ?? "");
    if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return problem(401, "Unauthorized");
    return c.json({ ran: [] });
  });

  api.on(["GET", "POST"], "/auth/*", (c) => getServices().auth.handler(c.req.raw));

  const requireUser = createMiddleware<{ Variables: { userId: string } }>(async (c, next) => {
    const session = await getServices().auth.api.getSession({ headers: c.req.raw.headers });
    if (!session) return problem(401, "Unauthorized");
    c.set("userId", session.user.id);
    await next();
  });
  api.use("/tracks", requireUser);
  api.use("/tracks/*", requireUser);

  api.get("/tracks", async (c) => c.json(await getServices().tracks.listTracks(c.get("userId"))));
  api.post("/tracks", async (c) =>
    c.json(await getServices().tracks.createTrack(c.get("userId"), await readJson(c.req.raw)), 201),
  );
  api.get("/tracks/:id", async (c) => {
    const track = await getServices().tracks.getTrack(c.get("userId"), c.req.param("id"));
    return track ? c.json(track) : problem(404, "Not Found");
  });
  api.patch("/tracks/:id", async (c) => {
    const track = await getServices().tracks.updateTrack(c.get("userId"), c.req.param("id"), await readJson(c.req.raw));
    return track ? c.json(track) : problem(404, "Not Found");
  });
  api.delete("/tracks/:id", async (c) =>
    (await getServices().tracks.deleteTrack(c.get("userId"), c.req.param("id")))
      ? c.body(null, 204)
      : problem(404, "Not Found"),
  );

  api.use("/tasks", requireUser);
  api.use("/tasks/*", requireUser);
  api.use("/today", requireUser);

  api.get("/today", async (c) =>
    c.json(await getServices().tasks.getToday(c.get("userId"), c.req.query("date"))),
  );
  api.post("/tasks", async (c) => {
    const task = await getServices().tasks.createTask(c.get("userId"), await readJson(c.req.raw));
    return task ? c.json(task, 201) : problem(404, "Not Found");
  });
  api.post("/tasks/:id/complete", async (c) => {
    const task = await getServices().tasks.completeTask(c.get("userId"), c.req.param("id"));
    return task ? c.json(task) : problem(404, "Not Found");
  });
  api.post("/tasks/:id/uncomplete", async (c) => {
    const task = await getServices().tasks.uncompleteTask(c.get("userId"), c.req.param("id"));
    return task ? c.json(task) : problem(404, "Not Found");
  });
  api.delete("/tasks/:id", async (c) =>
    (await getServices().tasks.deleteTask(c.get("userId"), c.req.param("id")))
      ? c.body(null, 204)
      : problem(404, "Not Found"),
  );

  api.patch("/tasks/:id/move", async (c) => {
    const task = await getServices().tasks.moveTask(c.get("userId"), c.req.param("id"), await readJson(c.req.raw));
    return task ? c.json(task) : problem(404, "Not Found");
  });

  api.use("/activity", requireUser);
  api.use("/activity/*", requireUser);

  api.get("/activity", async (c) =>
    c.json(await getServices().tasks.getActivity(c.get("userId"), { from: c.req.query("from"), to: c.req.query("to") })),
  );
  api.get("/activity/:date", async (c) => c.json(await getServices().tasks.getActivityDay(c.get("userId"), c.req.param("date"))));

  api.use("/plan", requireUser);
  api.use("/plan/*", requireUser);

  api.get("/plan", async (c) => {
    const plan = await getServices().planning.getPlan(c.get("userId"));
    return plan ? c.json(plan) : problem(404, "Not Found");
  });
  api.post("/plan/seed", async (c) => {
    const { planning } = getServices();
    const { created } = await planning.seedRoadmap(c.get("userId"));
    return c.json(await planning.getPlan(c.get("userId")), created ? 201 : 200);
  });
  api.post("/plan/reschedule", async (c) => {
    const { planning, clock } = getServices();
    const body = RescheduleRequest.parse(await readJson(c.req.raw));
    return c.json(await planning.rescheduleOverdue(c.get("userId"), body?.date ?? istToday(clock)));
  });

  api.get("/plan/calendar.ics", async (c) => {
    const { planning, clock } = getServices();
    const ics = await planning.calendarIcs(c.get("userId"), istToday(clock), clock.now());
    return c.body(ics, 200, { "content-type": "text/calendar; charset=utf-8" });
  });

  api.use("/cards", requireUser);
  api.use("/cards/*", requireUser);
  api.use("/gaps", requireUser);
  api.use("/gaps/*", requireUser);
  api.use("/revision/*", requireUser);

  api.get("/revision/due", async (c) => c.json(await getServices().revision.getDue(c.get("userId"), c.req.query("date"))));
  api.get("/cards", async (c) => c.json(await getServices().revision.listCards(c.get("userId"))));
  api.post("/cards", async (c) => c.json(await getServices().revision.createCard(c.get("userId"), await readJson(c.req.raw)), 201));
  api.patch("/cards/:id", async (c) => {
    const card = await getServices().revision.updateCard(c.get("userId"), c.req.param("id"), await readJson(c.req.raw));
    return card ? c.json(card) : problem(404, "Not Found");
  });
  api.delete("/cards/:id", async (c) =>
    (await getServices().revision.deleteCard(c.get("userId"), c.req.param("id"))) ? c.body(null, 204) : problem(404, "Not Found"),
  );
  api.post("/cards/:id/review", async (c) => {
    const card = await getServices().revision.reviewCard(c.get("userId"), c.req.param("id"), await readJson(c.req.raw));
    return card ? c.json(card) : problem(404, "Not Found");
  });

  api.get("/gaps", async (c) => c.json(await getServices().revision.listGaps(c.get("userId"))));
  api.post("/gaps", async (c) => c.json(await getServices().revision.createGap(c.get("userId"), await readJson(c.req.raw)), 201));
  api.post("/gaps/:id/card", async (c) => {
    const card = await getServices().revision.gapToCard(c.get("userId"), c.req.param("id"), await readJson(c.req.raw));
    return card ? c.json(card, 201) : problem(404, "Not Found");
  });
  api.delete("/gaps/:id", async (c) =>
    (await getServices().revision.deleteGap(c.get("userId"), c.req.param("id"))) ? c.body(null, 204) : problem(404, "Not Found"),
  );

  api.notFound(() => problem(404, "Not Found"));

  api.onError((err) => {
    if (err instanceof HTTPException) return problem(err.status, STATUS_CODES[err.status] ?? "Error");
    if (err instanceof z.ZodError) return problem(400, "Bad Request");
    if (err instanceof DayFullError) return problem(409, "Day is full");
    if (err.message === "Parent track not found") return problem(404, "Not Found");
    console.error(err);
    return problem(500, "Internal Server Error");
  });

  return api;
};

export const app = createApp();
