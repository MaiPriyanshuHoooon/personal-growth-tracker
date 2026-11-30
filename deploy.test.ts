import { createHash } from "node:crypto";
import { existsSync, globSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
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

const headerFor = (source: string, name: string) => {
  const entry = load().headers?.find((h) => h.source === source);
  return entry?.headers.find((h) => h.key.toLowerCase() === name.toLowerCase())?.value;
};
const allRoutesHeader = (name: string) => headerFor("/(.*)", name);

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
  it("api/index.ts exists and serves vercelApp", () => {
    expect(existsSync(new URL("api/index.ts", root))).toBe(true);
    expect(read("api/index.ts")).toMatch(/apps\/api\/src\/vercel/);
  });

  describe("web-standard method exports", () => {
    const load = () => import("./api/index.js");
    const methods = ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"] as const;

    it.each(methods)("exports %s as a function", async (method) => {
      const mod = (await load()) as Record<string, unknown>;
      expect(typeof mod[method]).toBe("function");
    });

    it("has no default export", async () => {
      expect(await load()).not.toHaveProperty("default");
    });

    it("GET /api/healthz returns 200 ok", async () => {
      const mod = await load();
      const response = await mod.GET(new Request("http://x/api/healthz"));
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({ status: "ok" });
    });
  });
});

describe("vercel.json build", () => {
  it("buildCommand builds tokens then the web app", () => {
    const cmd = load().buildCommand ?? "";
    expect(cmd).toMatch(/npm run tokens\s*&&.*(apps\/web|@pgt\/web).*build/);
  });

  it("buildCommand builds contracts before the web app", () => {
    expect(load().buildCommand ?? "").toMatch(/packages\/contracts run build\s*&&.*apps\/web/);
  });

  it("contracts runtime export is built JS", () => {
    const pkg = JSON.parse(read("packages/contracts/package.json")) as { exports: { ".": { default: string } } };
    expect(pkg.exports["."].default).toBe("./dist/index.js");
  });

  it("outputDirectory is apps/web/dist", () => {
    expect(load().outputDirectory).toBe("apps/web/dist");
  });
});

describe("vercel.json API rewrite", () => {
  const api = () => {
    const rule = load().rewrites?.find((r) => r.destination === "/api");
    expect(rule).toBeDefined();
    return new RegExp(`^${rule!.source}$`);
  };

  it.each([
    ["/api/healthz", true],
    ["/api/cron/daily", true],
    ["/api/a/b/c", true],
    ["/api", false],
    ["/today", false],
    ["/apix/y", false],
  ])("%s → /api is %s", (path, expected) => {
    expect(api().test(path)).toBe(expected);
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

  it.each([
    ["no saved theme", null, "dark", "violet", "spruce"],
    ["look system", { look: "system", accent: "azure" }, null, null, "azure"],
    ["look graphite", { look: "graphite", accent: "ember" }, "dark", null, "ember"],
    ["look casefile", { look: "casefile", accent: "violet" }, "light", null, "violet"],
    ["look spruce", { look: "spruce" }, "dark", "spruce", "spruce"],
    ["look ember", { look: "ember" }, "dark", "ember", "spruce"],
    ["look violet", { look: "violet" }, "dark", "violet", "spruce"],
    ["look crimson", { look: "crimson" }, "dark", "crimson", "spruce"],
    ["old mode light", { mode: "light", accent: "azure" }, "light", null, "azure"],
    ["old mode dark", { mode: "dark", accent: "azure" }, "dark", null, "azure"],
    ["old mode system", { mode: "system", accent: "azure" }, null, null, "azure"],
    ["unknown look", { look: "<script>", mode: "light" }, "dark", "violet", "spruce"],
  ] as const)("index.html pre-paint script handles %s", (_name, saved, mode, room, accent) => {
    const html = read("apps/web/index.html");
    const script = /<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/.exec(html)?.[1] ?? "";
    const attributes = new Map<string, string>([["data-mode", "light"], ["data-room", "ember"]]);
    const documentElement = {
      setAttribute: (name: string, value: string) => attributes.set(name, value),
      removeAttribute: (name: string) => attributes.delete(name),
    };
    const localStorage = { getItem: (key: string) => (key === "pgt-theme" && saved ? JSON.stringify(saved) : null) };
    new Function("localStorage", "document", script)(localStorage, { documentElement });
    expect(attributes.get("data-mode") ?? null).toBe(mode);
    expect(attributes.get("data-room") ?? null).toBe(room);
    expect(attributes.get("data-accent")).toBe(accent);
  });

  it("Content-Security-Policy script-src does not allow unsafe-inline or unsafe-eval", () => {
    const scriptSrc = directives(allRoutesHeader("Content-Security-Policy") ?? "").get("script-src") ?? [];
    expect(scriptSrc).not.toContain("'unsafe-inline'");
    expect(scriptSrc).not.toContain("'unsafe-eval'");
  });
});

describe("vercel.json caching headers", () => {
  it.each([["/assets/(.*)", "Cache-Control", "public, max-age=31536000, immutable"]])("%s sends %s: %s", (source, name, value) => {
    expect(headerFor(source, name)).toBe(value);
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

const localServerOnly = "apps/api/src/server.ts";
const functionSources = ["api/**/*.ts", "apps/api/src/**/*.ts"]
  .flatMap((pattern) => globSync(pattern, { cwd: fileURLToPath(root) }))
  .filter((file) => !/\.test\.ts$/.test(file))
  .sort();

const importStatements = (source: string) =>
  [...source.matchAll(/^\s*(import|export)\s+(type\s+)?[^;]*?\sfrom\s+["']([^"']+)["']/gm)].map((m) => ({
    isType: Boolean(m[2]),
    specifier: m[3]!,
  }));

const tsOnlyWorkspacePackages = () =>
  globSync("packages/*/package.json", { cwd: fileURLToPath(root) })
    .map((file) => JSON.parse(read(file)) as { name: string; exports?: Record<string, string | { default?: string }> })
    .filter((pkg) =>
      Object.values(pkg.exports ?? {})
        .map((target) => (typeof target === "string" ? target : target.default ?? ""))
        .some((runtimeTarget) => runtimeTarget.endsWith(".ts")),
    )
    .map((pkg) => pkg.name);

describe("vercel function ESM output", () => {
  it("finds source files", () => {
    expect(functionSources).toContain("api/index.ts");
    expect(functionSources).toContain("apps/api/src/vercel.ts");
  });

  it.each(functionSources)("%s uses .js on relative specifiers", (file) => {
    const relative = importStatements(read(file)).filter((i) => /^\.\.?\//.test(i.specifier));
    expect(relative.filter((i) => !i.specifier.endsWith(".js"))).toEqual([]);
  });

  it.each(functionSources.filter((file) => file !== localServerOnly))(
    "%s has no runtime import of a TS-source workspace package",
    (file) => {
      const packages = tsOnlyWorkspacePackages();
      const offenders = importStatements(read(file)).filter(
        (i) => !i.isType && packages.some((name) => i.specifier === name || i.specifier.startsWith(`${name}/`)),
      );
      expect(offenders).toEqual([]);
    },
  );
});

const css = read("apps/web/src/styles.css").replace(/\/\*[\s\S]*?\*\//g, "");

const blockAfter = (source: string, prelude: RegExp) => {
  const blocks: string[] = [];
  let rest = source;
  for (let found = prelude.exec(rest); found; found = prelude.exec(rest)) {
    const open = found.index + found[0].length;
    let depth = 1;
    let i = open;
    while (depth > 0 && i < rest.length) {
      if (rest[i] === "{") depth += 1;
      if (rest[i] === "}") depth -= 1;
      i += 1;
    }
    blocks.push(rest.slice(open, i - 1));
    rest = rest.slice(i);
  }
  return blocks;
};

const cssRules = (source: string) =>
  [...source.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({
    selectors: m[1]!.split(",").map((s) => s.trim().replace(/\s+/g, " ")),
    body: m[2]!,
  }));

const bodiesOf = (source: string, selector: string) =>
  cssRules(source)
    .filter((r) => r.selectors.includes(selector))
    .map((r) => r.body);

const declares = (body: string, property: string, value: RegExp) =>
  body.split(";").some((d) => {
    const [name, ...v] = d.split(":");
    return name?.trim() === property && value.test(v.join(":").trim());
  });

describe("styles.css: opaque move menu", () => {
  it("menu background is var(--mat-pop)", () => {
    expect(bodiesOf(css, ".menu").some((b) => declares(b, "background", /^var\(--mat-pop\)$/))).toBe(true);
  });

  it("menu has no backdrop-filter", () => {
    const menu = bodiesOf(css, ".menu");
    expect(menu.length).toBeGreaterThan(0);
    expect(menu.some((b) => /backdrop-filter/.test(b))).toBe(false);
  });
});

describe("styles.css: layout system", () => {
  it(".main is an inline-size container", () => {
    expect(bodiesOf(css, ".main").some((b) => declares(b, "container-type", /^inline-size$/))).toBe(true);
  });

  it("a wrapper caps content at 1280px and centres it", () => {
    expect(cssRules(css).some((r) => declares(r.body, "max-width", /^1280px$/) && declares(r.body, "margin-inline", /^auto$/))).toBe(true);
  });

  it("@container (min-width: 900px) defines a 12-column grid", () => {
    const wide = blockAfter(css, /@container\s*(?:\w+\s*)?\(min-width:\s*900px\)\s*\{/);
    expect(wide.length).toBeGreaterThan(0);
    expect(wide.some((block) => cssRules(block).some((r) => declares(r.body, "grid-template-columns", /^repeat\(12,/)))).toBe(true);
  });

  it.each([4, 6, 8])(".span-%i spans that many columns inside the wide container", (n) => {
    const wide = blockAfter(css, /@container\s*(?:\w+\s*)?\(min-width:\s*900px\)\s*\{/).join("\n");
    const spans = cssRules(wide).filter((r) => r.selectors.some((s) => s.endsWith(`.span-${n}`)));
    expect(spans.some((r) => declares(r.body, "grid-column", new RegExp(`^span ${n}$`)))).toBe(true);
  });
});

describe("styles.css: heatmap cell hover", () => {
  it.each([".heatmap-cell:hover", ".heatmap-cell:focus-visible"])("%s scales to 1.3 only when motion is allowed", (selector) => {
    const allowed = blockAfter(css, /@media\s*\(prefers-reduced-motion:\s*no-preference\)\s*\{/).join("\n");
    const reduced = blockAfter(css, /@media\s*\(prefers-reduced-motion:\s*reduce\)\s*\{/).join("\n");
    const scalesWhenAllowed = bodiesOf(allowed, selector).some((b) => declares(b, "transform", /^scale\(1\.3\)$/));
    const scalesAnywhere = bodiesOf(css, selector).some((b) => declares(b, "transform", /^scale\(1\.3\)$/));
    const disabledWhenReduced = cssRules(reduced).some((r) => r.selectors.some((s) => s.startsWith(".heatmap-cell")) && declares(r.body, "transform", /^none$/));
    expect(scalesAnywhere).toBe(true);
    expect(scalesWhenAllowed || disabledWhenReduced).toBe(true);
  });
});
