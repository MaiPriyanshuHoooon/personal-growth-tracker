import { STATUS_CODES } from "node:http";
import { Hono, type Context } from "hono";
import { streamSSE } from "hono/streaming";
import { secureHeaders } from "hono/secure-headers";
import { csrf } from "hono/csrf";
import { createMiddleware } from "hono/factory";
import { HTTPException } from "hono/http-exception";
import { betterAuth } from "better-auth";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { twoFactor } from "better-auth/plugins";
import { passkey } from "@better-auth/passkey";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { ApiEnv, CoachAgent, RescheduleRequest, type HealthResponse } from "@pgt/contracts";
import { getDb } from "./db/client.js";
import { pgErrorCode } from "./db/pg-error.js";
import * as schema from "./db/schema.js";
import { createTracksService, DuplicateMetricError, TrackHasTasksError } from "./modules/tracks/index.js";
import { createTasksService, DayFullError, istToday } from "./modules/tasks/index.js";
import { createPlanningService, PhaseLimitError } from "./modules/planning/index.js";
import { createGuitarService } from "./modules/guitar/index.js";
import { createRevisionService } from "./modules/revision/index.js";
import { createCareerService } from "./modules/career/index.js";
import { createChatService } from "./modules/chat/index.js";
import { ConfirmationMismatchError, createAccountService } from "./modules/account/index.js";
import { createInsightsService } from "./modules/insights/index.js";
import {
  AgentsCapError,
  AgentsNotConfiguredError,
  AgentsUnavailableError,
  InterviewConflictError,
  createHttpAgentsClient,
  createInterviewService,
  limitsFromEnv,
  type AgentsClient,
  type CapLimits,
} from "./modules/interview/index.js";
import type { Db } from "./modules/tracks/repo.js";

const problem = (status: number, title: string) =>
  new Response(JSON.stringify({ type: "about:blank", title, status }), {
    status,
    headers: { "content-type": "application/problem+json" },
  });

type AppOptions = { basePath?: string; db?: Db; now?: () => Date; authSecret?: string; baseURL?: string; agents?: AgentsClient; aiLimits?: CapLimits; canSignUp?: (email: string) => boolean };

export const parseAllowedEmails = (raw = "") => {
  const allowed = new Set(raw.split(",").map((email) => email.trim().toLowerCase()).filter(Boolean));
  return (email: string) => allowed.has(email.trim().toLowerCase());
};

const buildServices = (basePath: string, options: AppOptions) => {
  const env = ApiEnv.parse(process.env);
  const secret = options.authSecret ?? env.BETTER_AUTH_SECRET;
  const baseURL = options.baseURL ?? env.BETTER_AUTH_URL;
  if (!secret || !baseURL) throw new Error("BETTER_AUTH_SECRET and BETTER_AUTH_URL are required");
  const db = options.db ?? getDb();
  const canSignUp = options.canSignUp ?? parseAllowedEmails(env.ALLOWED_EMAILS);
  const auth = betterAuth({
    database: drizzleAdapter(db, {
      provider: "pg",
      schema: {
        user: schema.users,
        session: schema.session,
        account: schema.account,
        verification: schema.verification,
        twoFactor: schema.twoFactor,
        passkey: schema.passkey,
        rateLimit: schema.rateLimit,
      },
    }),
    secret,
    baseURL,
    basePath: `${basePath}/auth`,
    trustedOrigins: [baseURL],
    emailAndPassword: { enabled: true },
    rateLimit: { enabled: true, storage: "database" },
    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        if (ctx.path !== "/sign-up/email") return;
        const email = String(ctx.body?.email ?? "").trim().toLowerCase();
        const [existing] = await db.select({ id: schema.users.id }).from(schema.users).where(eq(schema.users.email, email));
        if (existing || !canSignUp(email)) throw new APIError("FORBIDDEN", { message: "Sign-up is not allowed" });
      }),
    },
    plugins: [twoFactor(), passkey({ rpID: new URL(baseURL).hostname, rpName: "Growth", origin: baseURL })],
  });
  const clock = { now: options.now ?? (() => new Date()) };
  const agents =
    options.agents ??
    (env.AGENTS_URL && env.INTERNAL_TOKEN
      ? createHttpAgentsClient({ url: env.AGENTS_URL, token: env.INTERNAL_TOKEN, fetch: globalThis.fetch })
      : undefined);
  const revision = createRevisionService(db, clock);
  const tracks = createTracksService(db);
  const tasks = createTasksService(db, clock);
  const career = createCareerService(db, clock);
  const lateInsights = { getSummary: (userId: string, date: string | undefined) => insights.getSummary(userId, date) };
  const planning = createPlanningService(db);
  const interview = createInterviewService(db, clock, {
    agents,
    planning,
    limits: options.aiLimits ?? limitsFromEnv(process.env),
    revision,
    tasks,
    tracks,
    career,
    insights: lateInsights,
  });
  const guitar = createGuitarService(db, clock);
  const insights = createInsightsService(db, clock, { tasks, planning, revision, guitar, interview });
  const chat = createChatService(db, clock, { agents, interview, tasks, revision, insights, tracks, planning });
  const account = createAccountService(db, clock);
  return { account, auth, clock, tracks, tasks, planning, revision, interview, guitar, insights, career, chat };
};

const PG_INT_MAX = 2_147_483_647;
const positiveInt = (raw: string) => (/^[1-9]\d{0,9}$/.test(raw) && Number(raw) <= PG_INT_MAX ? Number(raw) : null);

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

  api.use(csrf({ origin: (origin) => origin === (options.baseURL ?? process.env.BETTER_AUTH_URL) }));

  api.get("/healthz", (c) => c.json<HealthResponse>({ status: "ok" }));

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
  api.get("/tracks/:id/metrics", async (c) => {
    const metrics = await getServices().tracks.listMetrics(c.get("userId"), c.req.param("id"));
    return metrics ? c.json(metrics) : problem(404, "Not Found");
  });
  api.post("/tracks/:id/metrics", async (c) => {
    const metric = await getServices().tracks.createMetric(c.get("userId"), c.req.param("id"), await readJson(c.req.raw));
    return metric ? c.json(metric, 201) : problem(404, "Not Found");
  });
  api.delete("/tracks/:id/metrics/:metricId", async (c) =>
    (await getServices().tracks.deleteMetric(c.get("userId"), c.req.param("id"), c.req.param("metricId")))
      ? c.body(null, 204)
      : problem(404, "Not Found"),
  );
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
  api.get("/tasks", async (c) =>
    c.json(await getServices().tasks.getRange(c.get("userId"), { from: c.req.query("from"), to: c.req.query("to") })),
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

  api.patch("/tasks/:id", async (c) => {
    const task = await getServices().tasks.updateTask(c.get("userId"), c.req.param("id"), await readJson(c.req.raw));
    return task ? c.json(task) : problem(404, "Not Found");
  });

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

  const orNotFound = <T>(c: Context, value: T | null) =>
    value ? c.json(value) : problem(404, "Not Found");

  api.use("/plan", requireUser);
  api.use("/plan/*", requireUser);

  api.get("/plan", async (c) => {
    const plan = await getServices().planning.getPlan(c.get("userId"));
    return plan ? c.json(plan) : problem(404, "Not Found");
  });
  api.post("/plan/seed", async (c) => {
    const { planning } = getServices();
    const { created } = await planning.seedRoadmap(c.get("userId"), await readJson(c.req.raw));
    return c.json(await planning.getPlan(c.get("userId")), created ? 201 : 200);
  });
  api.patch("/plan", async (c) =>
    orNotFound(c, await getServices().planning.updatePlan(c.get("userId"), await readJson(c.req.raw))),
  );
  api.delete("/plan", async (c) =>
    (await getServices().planning.deletePlan(c.get("userId"))) ? c.body(null, 204) : problem(404, "Not Found"),
  );
  api.patch("/plan/phases/:number", async (c) => {
    const number = positiveInt(c.req.param("number"));
    return number === null
      ? problem(404, "Not Found")
      : orNotFound(c, await getServices().planning.updatePhase(c.get("userId"), number, await readJson(c.req.raw)));
  });
  api.post("/plan/phases", async (c) => {
    const plan = await getServices().planning.addPhase(c.get("userId"), await readJson(c.req.raw));
    return plan ? c.json(plan, 201) : problem(404, "Not Found");
  });
  api.delete("/plan/phases/:number", async (c) => {
    const number = positiveInt(c.req.param("number"));
    return number === null ? problem(404, "Not Found") : orNotFound(c, await getServices().planning.deletePhase(c.get("userId"), number));
  });
  api.post("/plan/weeks", async (c) => {
    const plan = await getServices().planning.addWeek(c.get("userId"), await readJson(c.req.raw));
    return plan ? c.json(plan, 201) : problem(404, "Not Found");
  });
  api.patch("/plan/weeks/:weekNo", async (c) => {
    const weekNo = positiveInt(c.req.param("weekNo"));
    return weekNo === null
      ? problem(404, "Not Found")
      : orNotFound(c, await getServices().planning.updateWeek(c.get("userId"), weekNo, await readJson(c.req.raw)));
  });
  api.delete("/plan/weeks/:weekNo", async (c) => {
    const weekNo = positiveInt(c.req.param("weekNo"));
    return weekNo === null ? problem(404, "Not Found") : orNotFound(c, await getServices().planning.deleteWeek(c.get("userId"), weekNo));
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

  api.use("/interviews", requireUser);
  api.use("/interviews/*", requireUser);
  api.use("/proposals", requireUser);
  api.use("/proposals/*", requireUser);

  api.post("/interviews", async (c) =>
    c.json(await getServices().interview.startInterview(c.get("userId"), await readJson(c.req.raw)), 201),
  );
  api.get("/interviews", async (c) => c.json(await getServices().interview.listInterviews(c.get("userId"))));
  api.get("/interviews/:id", async (c) => orNotFound(c, await getServices().interview.getInterview(c.get("userId"), c.req.param("id"))));
  api.post("/interviews/:id/turn", async (c) =>
    orNotFound(c, await getServices().interview.sendTurn(c.get("userId"), c.req.param("id"), await readJson(c.req.raw))),
  );
  api.post("/interviews/:id/hint", async (c) => orNotFound(c, await getServices().interview.askHint(c.get("userId"), c.req.param("id"))));
  api.post("/interviews/:id/finish", async (c) =>
    orNotFound(c, await getServices().interview.finishInterview(c.get("userId"), c.req.param("id"))),
  );
  api.get("/proposals", async (c) => c.json(await getServices().interview.listProposals(c.get("userId"), c.req.query("status"))));
  api.post("/proposals/:id/approve", async (c) =>
    orNotFound(c, await getServices().interview.approveProposal(c.get("userId"), c.req.param("id"))),
  );
  api.post("/proposals/:id/reject", async (c) =>
    orNotFound(c, await getServices().interview.rejectProposal(c.get("userId"), c.req.param("id"))),
  );

  api.use("/coach/*", requireUser);

  api.get("/coach/:agent", async (c) => {
    const agent = CoachAgent.safeParse(c.req.param("agent"));
    return agent.success ? c.json(await getServices().interview.getCoachThread(c.get("userId"), agent.data)) : problem(404, "Not Found");
  });
  api.post("/coach/:agent/turn", async (c) => {
    const agent = CoachAgent.safeParse(c.req.param("agent"));
    return agent.success
      ? c.json(await getServices().interview.sendCoachTurn(c.get("userId"), agent.data, await readJson(c.req.raw)))
      : problem(404, "Not Found");
  });

  api.use("/chat", requireUser);
  api.use("/chat/*", requireUser);

  api.get("/chat", async (c) => c.json(await getServices().chat.listConversations(c.get("userId"))));
  api.post("/chat", async (c) => c.json(await getServices().chat.createConversation(c.get("userId"), await readJson(c.req.raw)), 201));
  api.get("/chat/:id", async (c) => orNotFound(c, await getServices().chat.getThread(c.get("userId"), c.req.param("id"))));
  api.patch("/chat/:id", async (c) =>
    orNotFound(c, await getServices().chat.updateConversation(c.get("userId"), c.req.param("id"), await readJson(c.req.raw))),
  );
  api.delete("/chat/:id", async (c) =>
    (await getServices().chat.deleteConversation(c.get("userId"), c.req.param("id"))) ? c.body(null, 204) : problem(404, "Not Found"),
  );
  api.post("/chat/:id/messages", async (c) => {
    const events = await getServices().chat.sendMessage(c.get("userId"), c.req.param("id"), await readJson(c.req.raw));
    if (!events) return problem(404, "Not Found");
    return streamSSE(c, async (stream) => {
      for await (const { event, data } of events) await stream.writeSSE({ event, data: JSON.stringify(data) });
    });
  });

  api.use("/career/*", requireUser);
  api.use("/ai/*", requireUser);

  api.get("/career/applications", async (c) => c.json(await getServices().career.listApplications(c.get("userId"))));
  api.post("/career/applications", async (c) =>
    c.json(await getServices().career.createApplication(c.get("userId"), await readJson(c.req.raw)), 201),
  );
  api.patch("/career/applications/:id", async (c) =>
    orNotFound(c, await getServices().career.updateApplication(c.get("userId"), c.req.param("id"), await readJson(c.req.raw))),
  );
  api.delete("/career/applications/:id", async (c) =>
    (await getServices().career.deleteApplication(c.get("userId"), c.req.param("id"))) ? c.body(null, 204) : problem(404, "Not Found"),
  );

  api.get("/ai/usage", async (c) => c.json(await getServices().interview.getUsage(c.get("userId"), { days: c.req.query("days") })));

  api.use("/guitar/*", requireUser);

  api.get("/guitar/exercises", async (c) => c.json(await getServices().guitar.listExercises(c.get("userId"))));
  api.post("/guitar/exercises", async (c) =>
    c.json(await getServices().guitar.createExercise(c.get("userId"), await readJson(c.req.raw)), 201),
  );
  api.delete("/guitar/exercises/:id", async (c) =>
    (await getServices().guitar.deleteExercise(c.get("userId"), c.req.param("id"))) ? c.body(null, 204) : problem(404, "Not Found"),
  );
  api.get("/guitar/exercises/:id/tempo", async (c) =>
    orNotFound(c, await getServices().guitar.getTempo(c.get("userId"), c.req.param("id"))),
  );
  api.post("/guitar/exercises/:id/tempo", async (c) => {
    const log = await getServices().guitar.logTempo(c.get("userId"), c.req.param("id"), await readJson(c.req.raw));
    return log ? c.json(log, 201) : problem(404, "Not Found");
  });

  api.get("/guitar/repertoire", async (c) => c.json(await getServices().guitar.listSongs(c.get("userId"))));
  api.post("/guitar/repertoire", async (c) =>
    c.json(await getServices().guitar.createSong(c.get("userId"), await readJson(c.req.raw)), 201),
  );
  api.patch("/guitar/repertoire/:id", async (c) =>
    orNotFound(c, await getServices().guitar.updateSong(c.get("userId"), c.req.param("id"), await readJson(c.req.raw))),
  );
  api.delete("/guitar/repertoire/:id", async (c) =>
    (await getServices().guitar.deleteSong(c.get("userId"), c.req.param("id"))) ? c.body(null, 204) : problem(404, "Not Found"),
  );

  api.get("/guitar/sessions", async (c) =>
    c.json(await getServices().guitar.listSessions(c.get("userId"), { from: c.req.query("from"), to: c.req.query("to") })),
  );
  api.post("/guitar/sessions", async (c) =>
    c.json(await getServices().guitar.logSession(c.get("userId"), await readJson(c.req.raw)), 201),
  );

  api.use("/insights/*", requireUser);
  api.use("/rest-days", requireUser);
  api.use("/rest-days/*", requireUser);

  api.get("/insights/summary", async (c) => c.json(await getServices().insights.getSummary(c.get("userId"), c.req.query("date"))));
  api.get("/insights/charts", async (c) => c.json(await getServices().insights.getCharts(c.get("userId"), c.req.query("date"))));
  api.get("/insights/report", async (c) => c.json(await getServices().insights.getReport(c.get("userId"), c.req.query("week"))));

  api.get("/rest-days", async (c) => c.json(await getServices().insights.listRestDays(c.get("userId"))));
  api.post("/rest-days", async (c) => {
    const { rest, created } = await getServices().insights.addRestDay(c.get("userId"), await readJson(c.req.raw));
    return c.json(rest, created ? 201 : 200);
  });
  api.delete("/rest-days/:date", async (c) =>
    (await getServices().insights.removeRestDay(c.get("userId"), c.req.param("date"))) ? c.body(null, 204) : problem(404, "Not Found"),
  );

  api.use("/export", requireUser);
  api.use("/account", requireUser);

  api.get("/export", async (c) => {
    const { account, clock } = getServices();
    const data = await account.exportData(c.get("userId"));
    if (!data) return problem(404, "Not Found");
    return c.body(JSON.stringify(data), 200, {
      "content-type": "application/json",
      "content-disposition": `attachment; filename="growth-export-${istToday(clock)}.json"`,
      "cache-control": "no-store",
    });
  });
  api.delete("/account", async (c) => {
    await getServices().account.deleteAccount(c.get("userId"), await readJson(c.req.raw));
    return c.body(null, 204);
  });

  api.notFound(() => problem(404, "Not Found"));

  api.onError((err) => {
    if (err instanceof PhaseLimitError) return problem(409, "Phase limit reached");
    if (err instanceof HTTPException) return problem(err.status, STATUS_CODES[err.status] ?? "Error");
    if (err instanceof z.ZodError) return problem(400, "Bad Request");
    if (err instanceof ConfirmationMismatchError) return problem(400, "Bad Request");
    if (err instanceof DuplicateMetricError) return problem(409, "Metric already exists");
    if (err instanceof TrackHasTasksError) return problem(409, "Track has tasks");
    if (err instanceof DayFullError) return problem(409, "Day is full");
    if (err instanceof AgentsCapError) return problem(429, "Daily AI limit reached");
    if (err instanceof AgentsUnavailableError) return problem(502, "Bad Gateway");
    if (err instanceof AgentsNotConfiguredError) return problem(503, "AI is not configured");
    if (err instanceof InterviewConflictError) return problem(409, "Conflict");
    if (err.message === "Parent track not found") return problem(404, "Not Found");
    console.error(err.name, pgErrorCode(err));
    return problem(500, "Internal Server Error");
  });

  return api;
};

export const app = createApp();
