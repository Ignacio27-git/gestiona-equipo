import { describe, expect, it } from "vitest";

import { MIN_PASSWORD_LENGTH, validatePassword } from "@/application/access/password-policy";

describe("validatePassword", () => {
  it("requires at least 10 characters", () => {
    expect(MIN_PASSWORD_LENGTH).toBe(10);
  });

  it("rejects a 9-character password as too short before it reaches Supabase", () => {
    expect(validatePassword("123456789")).toEqual({ ok: false, error: { code: "too-short", min: 10 } });
  });

  it("accepts exactly 10 characters and returns the password untouched", () => {
    expect(validatePassword("  abcdefgh ")).toEqual({ ok: true, value: "  abcdefgh " });
  });

  it("reports a missing or non-string password as required", () => {
    expect(validatePassword("")).toEqual({ ok: false, error: { code: "required" } });
    expect(validatePassword(undefined)).toEqual({ ok: false, error: { code: "required" } });
  });
});
