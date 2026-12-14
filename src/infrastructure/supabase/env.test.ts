import { describe, expect, it } from "vitest";

import { readSupabaseEnv } from "@/infrastructure/supabase/env";

describe("readSupabaseEnv", () => {
  it("returns the project URL and the publishable key, trimmed", () => {
    const env = readSupabaseEnv({ SUPABASE_URL: " http://127.0.0.1:54321 ", SUPABASE_PUBLISHABLE_KEY: "pk-test" });

    expect(env).toEqual({ url: "http://127.0.0.1:54321", publishableKey: "pk-test" });
  });

  it("never exposes the secret key to session clients", () => {
    const env = readSupabaseEnv({
      SUPABASE_URL: "http://x.test",
      SUPABASE_PUBLISHABLE_KEY: "pk",
      SUPABASE_SECRET_KEY: "sk-must-not-leak",
    });

    expect(JSON.stringify(env)).not.toContain("sk-must-not-leak");
  });

  it("names the missing variable without printing any value", () => {
    expect(() => readSupabaseEnv({ SUPABASE_PUBLISHABLE_KEY: "pk-secret-value" })).toThrow(/SUPABASE_URL/);
    expect(() => readSupabaseEnv({ SUPABASE_URL: "http://x.test", SUPABASE_PUBLISHABLE_KEY: "   " })).toThrow(
      /SUPABASE_PUBLISHABLE_KEY/,
    );
    expect(() => readSupabaseEnv({ SUPABASE_PUBLISHABLE_KEY: "pk-secret-value" })).not.toThrow(/pk-secret-value/);
  });
});
