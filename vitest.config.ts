import { defineConfig } from "vitest/config";

// Unit tests for pure logic only; kept apart from vite.config.ts so the app's plugins don't load.
export default defineConfig({
  test: {
    include: ["src/**/*.test.ts"],
    environment: "node",
  },
});
