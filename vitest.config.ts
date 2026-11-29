import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    projects: ["packages/*", "apps/web", "apps/api", { test: { name: "deploy", include: ["deploy.test.ts"] } }],
  },
});
