import { execFileSync } from "node:child_process";

/** Local database container of this project (`supabase_db_<project_id>`). */
export const DB_CONTAINER = "supabase_db_gestiona-equipo";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The documented first-admin bootstrap for one account (there is no UI to create admins). */
export function adminBootstrapSql(userId: string): string {
  if (!UUID.test(userId)) throw new Error("Not a user id");
  return `insert into app_private.club_admins (user_id) values ('${userId}') on conflict (user_id) do nothing;`;
}

type Run = (command: string, args: string[]) => unknown;

/** Makes a fictitious account of the local stack a club admin, as the production bootstrap would. */
export function grantClubAdmin(userId: string, run: Run = (command, args) => execFileSync(command, args, { stdio: "pipe" })): void {
  run("docker", [
    "exec",
    DB_CONTAINER,
    "psql",
    "-U",
    "postgres",
    "-d",
    "postgres",
    "-v",
    "ON_ERROR_STOP=1",
    "-c",
    adminBootstrapSql(userId),
  ]);
}
