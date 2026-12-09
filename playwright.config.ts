import { defineConfig, devices } from "@playwright/test";

import { LOCAL_PORT, resolveE2eTarget } from "./tests/e2e/support/e2e-target";

// BASE_URL (non-empty) targets a deployed site and skips the local server (step 0.5).
const target = resolveE2eTarget(process.env);

export default defineConfig({
  testDir: "tests/e2e",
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
          reuseExistingServer: !process.env.CI,
          timeout: 180_000,
        },
      }),
});
