import "server-only";

import { createServerClient } from "@supabase/ssr";

import { authCookieOptions } from "./cookie-options";
import type { SupabaseEnv } from "./env";

type CookiePair = { name: string; value: string };

/** What the proxy gives the adapter: its request cookies and a sink for the refreshed ones. */
export interface ProxyCookieIo {
  getAll(): CookiePair[];
  setAll(cookies: (CookiePair & { options: object })[], headers: Record<string, string>): void;
}

/**
 * Refreshes the session cookie with getClaims() (verifies the JWT and rotates
 * the token when it expired). Only the proxy runs this; it never authorizes
 * anything by itself (AS-4).
 */
export async function refreshAuthSession(env: SupabaseEnv, io: ProxyCookieIo): Promise<{ authenticated: boolean }> {
  const client = createServerClient(env.url, env.publishableKey, {
    cookieOptions: authCookieOptions(),
    cookies: {
      getAll: () => io.getAll(),
      setAll: (cookies, headers) => io.setAll(cookies, headers),
    },
  });
  const { data, error } = await client.auth.getClaims();
  return { authenticated: !error && typeof data?.claims?.sub === "string" };
}
