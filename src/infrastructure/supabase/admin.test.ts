import { beforeEach, describe, expect, it, vi } from "vitest";

const { createClient } = vi.hoisted(() => ({ createClient: vi.fn(() => ({ auth: { admin: {} } })) }));
vi.mock("@supabase/supabase-js", () => ({ createClient }));

import { createAdminAuthClient, readAdminEnv } from "@/infrastructure/supabase/admin";

const ENV = { SUPABASE_URL: "http://127.0.0.1:54321", SUPABASE_SECRET_KEY: "sb_secret_unit_test_value" };

describe("readAdminEnv", () => {
  it("reads the project URL and the secret key", () => {
    expect(readAdminEnv(ENV)).toEqual({ url: "http://127.0.0.1:54321", secretKey: "sb_secret_unit_test_value" });
  });

  it("names the missing variable without printing any value", () => {
    expect(() => readAdminEnv({ SUPABASE_URL: ENV.SUPABASE_URL })).toThrow("Missing server environment variable SUPABASE_SECRET_KEY");
    expect(() => readAdminEnv({ SUPABASE_SECRET_KEY: ENV.SUPABASE_SECRET_KEY })).toThrow(
      "Missing server environment variable SUPABASE_URL",
    );
    expect(() => readAdminEnv({ SUPABASE_URL: "http://127.0.0.1:54321", SUPABASE_SECRET_KEY: "   " })).toThrow(
      /SUPABASE_SECRET_KEY/,
    );
    try {
      readAdminEnv({ SUPABASE_URL: ENV.SUPABASE_URL, SUPABASE_SECRET_KEY: "" });
    } catch (error) {
      expect(String(error)).not.toContain("127.0.0.1");
    }
  });
});

describe("createAdminAuthClient", () => {
  beforeEach(() => createClient.mockClear());

  it("builds a stateless client: it must never persist or refresh a session", () => {
    createAdminAuthClient(readAdminEnv(ENV));

    expect(createClient).toHaveBeenCalledWith("http://127.0.0.1:54321", "sb_secret_unit_test_value", {
      auth: { autoRefreshToken: false, persistSession: false },
    });
  });
});
