import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

type Header = { key: string; value: string };
type VercelConfig = {
  buildCommand?: string;
  outputDirectory?: string;
  rewrites?: { source: string; destination: string }[];
  headers?: { source: string; headers: Header[] }[];
  crons?: { path: string; schedule: string }[];
};

const root = new URL("./", import.meta.url);
const read = (path: string) => readFileSync(new URL(path, root), "utf8");
const load = (): VercelConfig => JSON.parse(read("vercel.json"));

const allRoutesHeader = (name: string) => {
  const entry = load().headers?.find((h) => h.source === "/(.*)");
  return entry?.headers.find((h) => h.key.toLowerCase() === name.toLowerCase())?.value;
};

const directives = (csp: string) =>
  new Map(
    csp
      .split(";")
      .map((d) => d.trim().split(/\s+/))
      .filter((parts) => parts[0])
      .map(([name, ...values]) => [name!.toLowerCase(), values] as const),
  );

const inlineScriptHash = () => {
  const html = read("apps/web/index.html");
  const scripts = [...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]!);
  expect(scripts).toHaveLength(1);
  return `'sha256-${createHash("sha256").update(scripts[0]!, "utf8").digest("base64")}'`;
};

describe("vercel function entry", () => {
  it("api/[[...route]].ts exists and serves vercelApp", () => {
    expect(existsSync(new URL("api/[[...route]].ts", root))).toBe(true);
    expect(read("api/[[...route]].ts")).toMatch(/apps\/api\/src\/vercel/);
  });
});

describe("vercel.json build", () => {
  it("buildCommand builds tokens then the web app", () => {
    const cmd = load().buildCommand ?? "";
    expect(cmd).toMatch(/npm run tokens\s*&&.*(apps\/web|@pgt\/web).*build/);
  });

  it("outputDirectory is apps/web/dist", () => {
    expect(load().outputDirectory).toBe("apps/web/dist");
  });
});

describe("vercel.json SPA rewrite", () => {
  const spa = () => {
    const rule = load().rewrites?.find((r) => r.destination === "/index.html");
    expect(rule).toBeDefined();
    return new RegExp(`^${rule!.source}$`);
  };

  it.each(["/", "/today", "/guitar/tuner", "/settings/theme"])("rewrites %s to /index.html", (path) => {
    expect(spa().test(path)).toBe(true);
  });

  it.each(["/api", "/api/healthz", "/api/cron/daily", "/assets/index-abc123.js", "/favicon.ico", "/manifest.webmanifest"])(
    "does not rewrite %s",
    (path) => {
      expect(spa().test(path)).toBe(false);
    },
  );
});

describe("vercel.json security headers for /(.*)", () => {
  it.each([
    ["X-Content-Type-Options", "nosniff"],
    ["Referrer-Policy", "strict-origin-when-cross-origin"],
    ["X-Frame-Options", "DENY"],
  ])("sends %s: %s", (name, value) => {
    expect(allRoutesHeader(name)).toBe(value);
  });

  it("sends Strict-Transport-Security with max-age >= 1 year and includeSubDomains", () => {
    const hsts = allRoutesHeader("Strict-Transport-Security") ?? "";
    const maxAge = Number(/max-age=(\d+)/i.exec(hsts)?.[1] ?? 0);
    expect(maxAge).toBeGreaterThanOrEqual(31536000);
    expect(hsts).toMatch(/includeSubDomains/i);
  });

  it.each(["camera=()", "microphone=(self)", "geolocation=()"])("Permissions-Policy contains %s", (rule) => {
    const policy = (allRoutesHeader("Permissions-Policy") ?? "").split(",").map((p) => p.trim());
    expect(policy).toContain(rule);
  });

  it.each([
    ["default-src", "'self'"],
    ["script-src", "'self'"],
    ["frame-ancestors", "'none'"],
    ["object-src", "'none'"],
    ["base-uri", "'self'"],
  ])("Content-Security-Policy %s includes %s", (directive, value) => {
    const csp = directives(allRoutesHeader("Content-Security-Policy") ?? "");
    expect(csp.get(directive)).toContain(value);
  });

  it("Content-Security-Policy script-src allows the index.html inline script by its sha256 hash", () => {
    const csp = directives(allRoutesHeader("Content-Security-Policy") ?? "");
    expect(csp.get("script-src")).toContain(inlineScriptHash());
  });

  it("Content-Security-Policy script-src does not allow unsafe-inline or unsafe-eval", () => {
    const scriptSrc = directives(allRoutesHeader("Content-Security-Policy") ?? "").get("script-src") ?? [];
    expect(scriptSrc).not.toContain("'unsafe-inline'");
    expect(scriptSrc).not.toContain("'unsafe-eval'");
  });
});

describe("vercel.json crons", () => {
  it("has at least one cron including /api/cron/daily", () => {
    const crons = load().crons ?? [];
    expect(crons.length).toBeGreaterThan(0);
    expect(crons.map((c) => c.path)).toContain("/api/cron/daily");
  });

  it("every cron runs on a daily schedule", () => {
    const crons = load().crons ?? [];
    expect(crons.length).toBeGreaterThan(0);
    for (const { path, schedule } of crons) {
      expect(path).toMatch(/^\/api\//);
      expect(schedule).toMatch(/^([0-5]?\d) ([01]?\d|2[0-3]) \* \* \*$/);
    }
  });
});
