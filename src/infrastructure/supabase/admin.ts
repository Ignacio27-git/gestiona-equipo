import "server-only";

import { createClient } from "@supabase/supabase-js";

import type { AdminAuthClient } from "./coach-accounts";

export interface AdminEnv {
  readonly url: string;
  readonly secretKey: string;
}

/**
 * The only module that reads SUPABASE_SECRET_KEY (CA-2). It is imported from
 * src/composition alone, and the key never reaches the browser or a log: errors
 * name the variable, never a value.
 */
export function readAdminEnv(env: Readonly<Record<string, string | undefined>> = process.env): AdminEnv {
  const url = env.SUPABASE_URL?.trim();
  const secretKey = env.SUPABASE_SECRET_KEY?.trim();
  if (!url) throw new Error("Missing server environment variable SUPABASE_URL");
  if (!secretKey) throw new Error("Missing server environment variable SUPABASE_SECRET_KEY");
  return { url, secretKey };
}

/** A stateless client: it holds no session and refreshes nothing. Only `auth.admin.*` is used from it. */
export function createAdminAuthClient(env: AdminEnv = readAdminEnv()): AdminAuthClient {
  const client = createClient(env.url, env.secretKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  return client as unknown as AdminAuthClient;
}
