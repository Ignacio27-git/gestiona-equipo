import { describe, expect, it } from "vitest";

import { authCookieOptions } from "@/infrastructure/supabase/cookie-options";

describe("authCookieOptions", () => {
  it("makes the session cookies unreadable from scripts, since the browser holds no Supabase client (D-25)", () => {
    expect(authCookieOptions("production")).toMatchObject({ httpOnly: true, sameSite: "lax", path: "/" });
  });

  it("requires HTTPS in production only, so the local http server can still set cookies", () => {
    expect(authCookieOptions("production").secure).toBe(true);
    expect(authCookieOptions("development").secure).toBe(false);
    expect(authCookieOptions(undefined).secure).toBe(false);
  });
});
