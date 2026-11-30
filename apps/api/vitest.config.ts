import { defineConfig } from "vitest/config";

export default defineConfig({ resolve: { conditions: ["source"] }, test: { testTimeout: 20_000 } });
