// Maps `supabase status -o json` of the local stack to the server-only SUPABASE_* variables (D-25).
// Used by the CI e2e job: `pnpm exec tsx scripts/local-supabase-env.ts >> "$GITHUB_ENV"`.
// Only the local, throwaway stack keys are ever printed; nothing here talks to a remote project.
import { execFileSync } from "node:child_process";
import { basename } from "node:path";

export type SupabaseStatus = Readonly<Record<string, unknown>>;

const MAPPING = [
  ["SUPABASE_URL", "API_URL"],
  ["SUPABASE_PUBLISHABLE_KEY", "PUBLISHABLE_KEY"],
  ["SUPABASE_SECRET_KEY", "SECRET_KEY"],
] as const;

/** Parses the status JSON, ignoring CLI chatter (update notices) around the object. */
export function parseStatusJson(raw: string): SupabaseStatus {
  const start = raw.indexOf("{");
  const end = raw.lastIndexOf("}");
  if (start === -1 || end < start) throw new Error("supabase status did not print a JSON object");
  return JSON.parse(raw.slice(start, end + 1)) as SupabaseStatus;
}

/** `NAME=value` lines in a fixed order; throws naming the status key that is missing or empty. */
export function toEnvLines(status: SupabaseStatus): string[] {
  return MAPPING.map(([name, key]) => {
    const value = status[key];
    if (typeof value !== "string" || value === "") throw new Error(`supabase status has no ${key}`);
    return `${name}=${value}`;
  });
}

/** Asks the Supabase CLI for the status of the running local stack. */
export function readLocalStatus(): SupabaseStatus {
  const raw = execFileSync("pnpm", ["exec", "supabase", "status", "-o", "json"], {
    encoding: "utf8",
    shell: process.platform === "win32",
    stdio: ["ignore", "pipe", "ignore"],
  });
  return parseStatusJson(raw);
}

function main(): void {
  console.log(toEnvLines(readLocalStatus()).join("\n"));
}

// Run only as the entry script, never when imported by a test.
if (basename(process.argv[1] ?? "") === "local-supabase-env.ts") main();
