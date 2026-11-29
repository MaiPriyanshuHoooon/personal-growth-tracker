import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  resolve: { conditions: ["source"] },
  test: { environment: "jsdom", setupFiles: ["./vitest.setup.ts"] },
});
