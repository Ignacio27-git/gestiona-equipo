// @vitest-environment node
import { describe, expect, test, vi } from "vitest";

import { resolveLocalSupabaseEnv } from "../e2e/support/supabase-env";

const STATUS = {
  API_URL: "http://127.0.0.1:54321",
  PUBLISHABLE_KEY: "sb_publishable_status",
  SECRET_KEY: "sb_secret_status",
};

describe("resolveLocalSupabaseEnv", () => {
  test("uses the variables already exported (CI, or a developer who exported them) without calling the CLI", () => {
    const readStatus = vi.fn(() => STATUS);

    const env = resolveLocalSupabaseEnv(
      { SUPABASE_URL: "http://localhost:54321", SUPABASE_PUBLISHABLE_KEY: "pk", SUPABASE_SECRET_KEY: "sk" },
      readStatus,
    );

    expect(env).toEqual({ SUPABASE_URL: "http://localhost:54321", SUPABASE_PUBLISHABLE_KEY: "pk", SUPABASE_SECRET_KEY: "sk" });
    expect(readStatus).not.toHaveBeenCalled();
  });

  test("falls back to the running local stack when the variables are missing or incomplete", () => {
    const expected = {
      SUPABASE_URL: "http://127.0.0.1:54321",
      SUPABASE_PUBLISHABLE_KEY: "sb_publishable_status",
      SUPABASE_SECRET_KEY: "sb_secret_status",
    };

    expect(resolveLocalSupabaseEnv({}, () => STATUS)).toEqual(expected);
    expect(resolveLocalSupabaseEnv({ SUPABASE_URL: "http://127.0.0.1:54321" }, () => STATUS)).toEqual(expected);
  });

  test("refuses a project that is not local: the e2e run creates and bans fictitious users with the secret key", () => {
    expect(() =>
      resolveLocalSupabaseEnv(
        { SUPABASE_URL: "https://abcdefgh.supabase.co", SUPABASE_PUBLISHABLE_KEY: "pk", SUPABASE_SECRET_KEY: "sk" },
        () => STATUS,
      ),
    ).toThrow(/non-local/);
  });

  test("never echoes a key in the error", () => {
    expect(() =>
      resolveLocalSupabaseEnv(
        { SUPABASE_URL: "https://x.supabase.co", SUPABASE_PUBLISHABLE_KEY: "pk-leak", SUPABASE_SECRET_KEY: "sk-leak" },
        () => STATUS,
      ),
    ).not.toThrow(/sk-leak|pk-leak/);
  });
});
