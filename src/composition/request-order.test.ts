// @vitest-environment node
import { describe, expect, it, vi } from "vitest";

/**
 * During `next build`, `cookies()` is how Next.js learns a route is dynamic and stops prerendering it.
 * If the environment were read first, a build without Supabase variables (CI) would fail on the missing
 * variable before Next.js ever saw the dynamic API. So every request factory must await the cookies first.
 */
const DYNAMIC_BAILOUT = new Error("dynamic usage: cookies");
const ENV_READ = new Error("environment read before cookies");

vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({
  cookies: async () => {
    throw DYNAMIC_BAILOUT;
  },
}));
vi.mock("@/infrastructure/supabase/env", () => ({
  readSupabaseEnv: () => {
    throw ENV_READ;
  },
}));

import { listCoachAccounts } from "@/composition/admin";
import { calendarFor } from "@/composition/match";
import { createRequestAccess } from "@/composition/session";
import { teamDetailsFor } from "@/composition/team";

describe("request factories read the cookies before the environment", () => {
  it.each([
    ["session", () => createRequestAccess()],
    ["admin", () => listCoachAccounts()],
    ["match", () => calendarFor("team-id")],
    ["team", () => teamDetailsFor("team-id")],
  ])("%s surfaces the dynamic bail-out, not a missing variable", async (_name, run) => {
    await expect(run()).rejects.toBe(DYNAMIC_BAILOUT);
  });
});
