import { readLocalStatus, toEnvLines, type SupabaseStatus } from "../../../scripts/local-supabase-env";

export type LocalSupabaseEnv = {
  SUPABASE_URL: string;
  SUPABASE_PUBLISHABLE_KEY: string;
  SUPABASE_SECRET_KEY: string;
};

const NAMES = ["SUPABASE_URL", "SUPABASE_PUBLISHABLE_KEY", "SUPABASE_SECRET_KEY"] as const;
const LOCAL_HOSTS = new Set(["127.0.0.1", "localhost", "[::1]"]);

/**
 * Variables for the app server and for the test process. The e2e run creates,
 * bans and re-passwords fictitious users with the secret key, so anything that
 * is not the local stack is refused (the error never prints a key).
 */
export function resolveLocalSupabaseEnv(
  env: Readonly<Record<string, string | undefined>>,
  readStatus: () => SupabaseStatus = readLocalStatus,
): LocalSupabaseEnv {
  const exported = NAMES.every((name) => (env[name] ?? "").trim() !== "");
  const values: Record<string, string> = exported
    ? Object.fromEntries(NAMES.map((name) => [name, (env[name] as string).trim()]))
    : Object.fromEntries(toEnvLines(readStatus()).map((line) => [line.slice(0, line.indexOf("=")), line.slice(line.indexOf("=") + 1)]));

  const host = new URL(values.SUPABASE_URL as string).hostname;
  if (!LOCAL_HOSTS.has(host)) {
    throw new Error(`Refusing to run e2e against a non-local Supabase project (host "${host}").`);
  }
  return values as LocalSupabaseEnv;
}
