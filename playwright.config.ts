import { defineConfig, devices } from "@playwright/test";

import { LOCAL_PORT, resolveE2eTarget } from "./tests/e2e/support/e2e-target";
import { resolveLocalSupabaseEnv, type LocalSupabaseEnv } from "./tests/e2e/support/supabase-env";

// BASE_URL (non-empty) targets a deployed site and skips the local server (step 0.5).
const target = resolveE2eTarget(process.env);

// A local run talks to the local Supabase stack, never to whatever .env.local points at: the app server and the
// test workers get the same three server-only variables. Without a running stack the config still loads, and
// global-setup fails loudly (start it with `pnpm db:start`) instead of the auth specs skipping.
function localSupabase(): Partial<LocalSupabaseEnv> {
  if (target.remote) return {};
  try {
    return resolveLocalSupabaseEnv(process.env);
  } catch {
    return {};
  }
}
const supabaseEnv = localSupabase();
Object.assign(process.env, supabaseEnv);

export default defineConfig({
  testDir: "tests/e2e",
  globalSetup: "./tests/e2e/support/global-setup.ts",
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  reporter: "list",
  use: { baseURL: target.baseURL, trace: "on-first-retry" },
  projects: [{ name: "mobile-chromium", use: { ...devices["Pixel 7"] } }],
  ...(target.remote
    ? {}
    : {
        webServer: {
          command: `pnpm build && pnpm start --port ${LOCAL_PORT}`,
          url: target.baseURL,
          env: supabaseEnv as Record<string, string>,
          reuseExistingServer: !process.env.CI,
          timeout: 180_000,
        },
      }),
});
