import "server-only";

export interface SupabaseEnv {
  readonly url: string;
  readonly publishableKey: string;
}

function required(env: Readonly<Record<string, string | undefined>>, name: string): string {
  const value = env[name]?.trim();
  // Only the variable name is reported, never a value.
  if (!value) throw new Error(`Missing server environment variable ${name}`);
  return value;
}

/** Session clients get the project URL and the publishable key only; the secret key lives in one admin module (CA-2). */
export function readSupabaseEnv(env: Readonly<Record<string, string | undefined>> = process.env): SupabaseEnv {
  return { url: required(env, "SUPABASE_URL"), publishableKey: required(env, "SUPABASE_PUBLISHABLE_KEY") };
}
