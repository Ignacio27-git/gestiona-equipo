import "server-only";

import { createServerClient } from "@supabase/ssr";

import type { AuthenticatorClient } from "./authenticator";
import { authCookieOptions } from "./cookie-options";
import type { SupabaseEnv } from "./env";
import type { AccountsDataClient } from "./coach-accounts";
import type { MembershipsClient } from "./memberships";
import type { TeamCatalogClient } from "./team-catalog";
import type { QueryClient } from "./query-types";
import type { DirectoryClient } from "./team-directory";
import type { ViewerClient } from "./viewer";

/** The slice of Next's `cookies()` store that Supabase needs. */
export interface CookieStore {
  getAll(): { name: string; value: string }[];
  set(name: string, value: string, options?: object): void;
}

/**
 * Cookie methods for @supabase/ssr. A Server Component cannot write cookies:
 * the failed write is ignored because the proxy refreshes the session on
 * every request (AS-4).
 */
export function toSupabaseCookies(store: CookieStore): {
  getAll(): { name: string; value: string }[];
  setAll(cookies: { name: string; value: string; options: object }[]): void;
} {
  return {
    getAll: () => store.getAll(),
    setAll(cookiesToSet) {
      try {
        for (const { name, value, options } of cookiesToSet) store.set(name, value, options);
      } catch {
        // Read-only context (Server Component).
      }
    },
  };
}

/** The only operations the adapters use; narrowing keeps the generated client types out of the rest of the code. */
export type SessionClient = ViewerClient &
  DirectoryClient &
  AuthenticatorClient &
  AccountsDataClient &
  TeamCatalogClient &
  MembershipsClient &
  QueryClient;

/** Per-request client that runs as the signed-in user, so RLS applies. Never reused across requests. */
export function createSessionClient(env: SupabaseEnv, store: CookieStore): SessionClient {
  const client = createServerClient(env.url, env.publishableKey, {
    cookies: toSupabaseCookies(store),
    cookieOptions: authCookieOptions(),
  });
  return client as unknown as SessionClient;
}
