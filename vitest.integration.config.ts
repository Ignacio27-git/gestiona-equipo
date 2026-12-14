import { fileURLToPath } from "node:url";

import { defineConfig } from "vitest/config";

/**
 * Integration suite: adapters against the local Supabase stack (`pnpm db:start`), run by `pnpm test:integration`.
 * It is kept out of `pnpm test` because it needs Docker; CI runs it in the db job.
 */
export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    // `server-only` throws outside a server bundle; tests import server modules directly.
    alias: { "server-only": fileURLToPath(new URL("./tests/support/server-only-stub.ts", import.meta.url)) },
    environment: "node",
    testTimeout: 30_000,
    hookTimeout: 60_000,
    include: ["tests/integration/**/*.test.ts"],
  },
});
