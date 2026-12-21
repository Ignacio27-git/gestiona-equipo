import { defineConfig, devices } from "@playwright/test";

import { LOCAL_PORT, RFAF_UNCONFIGURED_PORT, resolveE2eTarget } from "./tests/e2e/support/e2e-target";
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
  // The production build registers a service worker; only tests/e2e/pwa-offline.spec.ts wants it, so every other spec
  // runs without one (a worker would serve snapshots and hide what the page really does).
  use: { baseURL: target.baseURL, trace: "on-first-retry", serviceWorkers: "block" },
  projects: [
    // The RFAF onboarding spec needs a server whose RFAF_CONTACT is blank, so only its own project runs it.
    {
      name: "mobile-chromium",
      use: { ...devices["Pixel 7"] },
      ...(target.remote ? {} : { testIgnore: /rfaf-onboarding\.spec\.ts/ }),
    },
    ...(target.remote
      ? []
      : [
          {
            name: "rfaf-unconfigured",
            testMatch: /rfaf-onboarding\.spec\.ts/,
            use: { ...devices["Pixel 7"], baseURL: `http://localhost:${RFAF_UNCONFIGURED_PORT}` },
          },
        ]),
  ],
  ...(target.remote
    ? {}
    : {
        // Playwright starts these in order and waits for each URL. Neither is ever reused: the first one builds
        // fresh code every run (and must not rebuild .next under a server that is already running), the second
        // serves that same build. RFAF_CONTACT is read at runtime, so one build serves both; the defined empty
        // value is never overwritten from .env.local.
        webServer: [
          {
            command: `pnpm build && pnpm start --port ${RFAF_UNCONFIGURED_PORT}`,
            url: `http://localhost:${RFAF_UNCONFIGURED_PORT}`,
            env: { ...supabaseEnv, RFAF_CONTACT: "" } as Record<string, string>,
            reuseExistingServer: false,
            timeout: 180_000,
          },
          {
            command: `pnpm start --port ${LOCAL_PORT}`,
            url: target.baseURL,
            env: supabaseEnv as Record<string, string>,
            reuseExistingServer: false,
            timeout: 180_000,
          },
        ],
      }),
});
