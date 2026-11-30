import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    maxWorkers: 4,
    projects: ["packages/*", "apps/web", "apps/api", { test: { name: "deploy", include: ["deploy.test.ts"] } }],
  },
});
