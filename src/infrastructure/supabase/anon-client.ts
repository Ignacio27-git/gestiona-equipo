import "server-only";

import { createClient } from "@supabase/supabase-js";

import type { SupabaseEnv } from "./env";
import type { QueryClient } from "./query-types";

/** The family calendar only calls one RPC; anon has no table grants, so nothing else could work anyway. */
export type AnonClient = Pick<QueryClient, "rpc">;

/**
 * A cookieless client with the publishable key and no session of any kind: it reads no cookie, stores no token
 * and refreshes nothing, so a family visitor is always the `anon` role (FC-1). Built per call, never shared.
 */
export function createAnonClient(env: SupabaseEnv): AnonClient {
  const client = createClient(env.url, env.publishableKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  return client as unknown as AnonClient;
}
