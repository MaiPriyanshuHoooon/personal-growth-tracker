import { beforeEach, describe, expect, it } from "vitest";
import { Application } from "@pgt/contracts";
import { createTestApp, expectProblem, type TestClient } from "./http-client.fixture";

const MISSING_ID = "00000000-0000-4000-8000-000000000000";
const URL = "/career/applications";
const input = { company: "Stripe", role: "Backend engineer" };

let clock: Date;
let ctx: Awaited<ReturnType<typeof createTestApp>>;
let owner: TestClient;
let other: TestClient;

beforeEach(async () => {
  clock = new Date("2026-11-30T04:00:00.000Z");
  ctx = await createTestApp({ now: () => clock });
  owner = await ctx.signedUp("owner@example.com");
  other = await ctx.signedUp("other@example.com");
});

const tick = () => {
  clock = new Date(clock.getTime() + 60_000);
};

const create = async (overrides: Record<string, unknown> = {}, user: TestClient = owner) => {
  tick();
  const res = await user.send("POST", URL, { ...input, ...overrides });
  expect(res.status).toBe(201);
  expect(res.headers.get("content-type")).toContain("application/json");
  return Application.parse(await res.json());
};

const list = async (user: TestClient = owner) => {
  const res = await user.send("GET", URL);
  expect(res.status).toBe(200);
  return Application.array().parse(await res.json());
};

const patch = async (id: string, body: unknown, user: TestClient = owner) => {
  tick();
  const res = await user.send("PATCH", `${URL}/${id}`, body);
  expect(res.status).toBe(200);
  return Application.parse(await res.json());
};

const board = async (user: TestClient = owner) => (await list(user)).map((a) => [a.stage, a.company, a.position]);

describe("career applications", () => {
  it("POST returns 201 with defaults: wishlist, empty referral and notes, no applied date, position 0", async () => {
    const created = await create();
    expect(created).toMatchObject({ ...input, stage: "wishlist", referral: "", notes: "", appliedOn: null, position: 0 });
    expect(created.createdAt).toBeInstanceOf(Date);
  });

  it("POST trims and keeps every field", async () => {
    const created = await create({ company: "  Stripe ", role: " Backend engineer\n", stage: "applied", referral: "Asha", notes: "Ping in a week", appliedOn: "2026-11-28" });
    expect(created).toMatchObject({ company: "Stripe", role: "Backend engineer", stage: "applied", referral: "Asha", notes: "Ping in a week", appliedOn: "2026-11-28" });
  });

  it("POST appends to the end of its stage", async () => {
    await create({ company: "A" });
    await create({ company: "B", stage: "applied" });
    expect((await create({ company: "C" })).position).toBe(1);
  });

  it("GET lists only the caller's applications, by stage order then position", async () => {
    await create({ company: "Offer Co", stage: "offer" });
    await create({ company: "Wish 1" });
    await create({ company: "Rejected Co", stage: "rejected" });
    await create({ company: "Applied Co", stage: "applied" });
    await create({ company: "Wish 2" });
    await create({ company: "Screen Co", stage: "screen" });
    await create({ company: "Interview Co", stage: "interview" });
    await create({ company: "Theirs" }, other);
    expect(await board()).toEqual([
      ["wishlist", "Wish 1", 0],
      ["wishlist", "Wish 2", 1],
      ["applied", "Applied Co", 0],
      ["screen", "Screen Co", 0],
      ["interview", "Interview Co", 0],
      ["offer", "Offer Co", 0],
      ["rejected", "Rejected Co", 0],
    ]);
    expect((await list(other)).map((a) => a.company)).toEqual(["Theirs"]);
  });

  it("PATCH moving the stage alone appends to the end of the new stage", async () => {
    const a = await create({ company: "A" });
    await create({ company: "B", stage: "applied" });
    expect(await patch(a.id, { stage: "applied" })).toMatchObject({ stage: "applied", position: 1 });
    expect(await board()).toEqual([
      ["applied", "B", 0],
      ["applied", "A", 1],
    ]);
  });

  it("PATCH with stage and position inserts there and shifts the rest down", async () => {
    const a = await create({ company: "A" });
    await create({ company: "B", stage: "applied" });
    await create({ company: "C", stage: "applied" });
    expect(await patch(a.id, { stage: "applied", position: 0 })).toMatchObject({ stage: "applied", position: 0 });
    expect(await board()).toEqual([
      ["applied", "A", 0],
      ["applied", "B", 1],
      ["applied", "C", 2],
    ]);
  });

  it("PATCH position reorders within a stage", async () => {
    await create({ company: "A" });
    await create({ company: "B" });
    const c = await create({ company: "C" });
    await patch(c.id, { position: 0 });
    expect(await board()).toEqual([
      ["wishlist", "C", 0],
      ["wishlist", "A", 1],
      ["wishlist", "B", 2],
    ]);
  });

  it.each([
    ["role", { role: "Staff engineer" }],
    ["referral and notes", { referral: "Ravi", notes: "Onsite booked" }],
    ["applied date", { appliedOn: "2026-11-29" }],
  ])("PATCH updates the %s", async (_label, body) => {
    const a = await create();
    expect(await patch(a.id, body)).toMatchObject({ id: a.id, ...body });
    expect((await list())[0]).toMatchObject(body);
  });

  it("PATCH with a null applied date clears it", async () => {
    const a = await create({ appliedOn: "2026-11-28" });
    expect((await patch(a.id, { appliedOn: null })).appliedOn).toBeNull();
  });

  it("DELETE returns 204 and removes only that application", async () => {
    const a = await create({ company: "A" });
    const b = await create({ company: "B" });
    const res = await owner.send("DELETE", `${URL}/${a.id}`);
    expect(res.status).toBe(204);
    expect((await list()).map((x) => x.id)).toEqual([b.id]);
  });

  it("DELETE renumbers the column so the next card gets a free position", async () => {
    const a = await create({ company: "A" });
    const b = await create({ company: "B" });
    const c = await create({ company: "C" });
    await owner.send("DELETE", `${URL}/${b.id}`);
    const d = await create({ company: "D" });
    expect((await list()).map((x) => [x.id, x.position])).toEqual([
      [a.id, 0],
      [c.id, 1],
      [d.id, 2],
    ]);
  });

  it.each([
    ["POST", "empty company", { ...input, company: "" }],
    ["POST", "whitespace role", { ...input, role: "  " }],
    ["POST", "81-char company", { ...input, company: "a".repeat(81) }],
    ["POST", "121-char referral", { ...input, referral: "a".repeat(121) }],
    ["POST", "2001-char notes", { ...input, notes: "a".repeat(2001) }],
    ["POST", "unknown stage", { ...input, stage: "ghosted" }],
    ["POST", "bad applied date", { ...input, appliedOn: "2026-02-30" }],
    ["POST", "missing role", { company: "Stripe" }],
    ["POST", "a non-object body", [input]],
    ["POST", "malformed JSON", "{not json"],
    ["POST", "no body", undefined],
    ["PATCH", "unknown stage", { stage: "ghosted" }],
    ["PATCH", "negative position", { position: -1 }],
    ["PATCH", "fractional position", { position: 0.5 }],
    ["PATCH", "empty company", { company: "" }],
    ["PATCH", "malformed JSON", "{not json"],
  ])("%s with %s returns 400 and changes nothing", async (method, _label, body) => {
    const a = await create({ company: "Kept" });
    const before = await list();
    await expectProblem(await owner.send(method, method === "POST" ? URL : `${URL}/${a.id}`, body), 400);
    expect(await list()).toEqual(before);
  });

  it.each([
    ["PATCH", { stage: "offer" }],
    ["DELETE", undefined],
  ])("%s on a missing id returns 404", async (method, body) => {
    await expectProblem(await owner.send(method, `${URL}/${MISSING_ID}`, body), 404);
  });
});

type Actor = "anonymous" | "forged" | "other" | "owner";
type Ids = { applicationId: string };

const routes = [
  { route: "GET /career/applications", method: "GET", path: () => URL, body: undefined, other: 200, owner: 200 },
  { route: "POST /career/applications", method: "POST", path: () => URL, body: { company: "Hijack", role: "X" }, other: 201, owner: 201 },
  { route: "PATCH /career/applications/:id", method: "PATCH", path: ({ applicationId }: Ids) => `${URL}/${applicationId}`, body: { stage: "offer" }, other: 404, owner: 200 },
  { route: "DELETE /career/applications/:id", method: "DELETE", path: ({ applicationId }: Ids) => `${URL}/${applicationId}`, body: undefined, other: 404, owner: 204 },
] as const;

const actors: Actor[] = ["anonymous", "forged", "other", "owner"];

describe("career authz matrix", () => {
  it.each(
    routes.flatMap((row) =>
      actors.map((actor) => ({ ...row, actor, expected: actor === "anonymous" || actor === "forged" ? 401 : row[actor] })),
    ),
  )("$route as $actor returns $expected", async ({ method, path, body, actor, expected }) => {
    const application = await create();
    const caller = actor === "owner" ? owner : actor === "other" ? other : ctx.client();
    const forged = actor === "forged" ? { cookie: "better-auth.session_token=forged.value" } : {};
    const res = await caller.send(method, path({ applicationId: application.id }), body, forged);
    if (expected >= 400) await expectProblem(res, expected);
    else expect(res.status).toBe(expected);
    if (actor !== "owner") expect(await list()).toEqual([application]);
    if (actor === "other" && method === "GET") expect(await res.json()).toEqual([]);
  });
});
