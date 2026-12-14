import { fileURLToPath } from "node:url";

import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react()],
  resolve: { tsconfigPaths: true },
  test: {
    // `server-only` throws outside a server bundle; tests import server modules directly.
    alias: { "server-only": fileURLToPath(new URL("./tests/support/server-only-stub.ts", import.meta.url)) },
    environment: "jsdom",
    // The first ESLint call (tests/architecture) cold-starts type-aware linting; 5s is too tight under parallel load.
    testTimeout: 30_000,
    setupFiles: ["./vitest.setup.ts"],
    include: [
      "src/**/*.test.{ts,tsx}",
      "scripts/**/*.test.ts",
      "tests/architecture/**/*.test.ts",
      "tests/infra/**/*.test.ts",
    ],
    exclude: ["tests/e2e/**", "node_modules/**"],
  },
});
