import { createClient, type SupabaseClient } from "@supabase/supabase-js";

import { FORMAT_PRESETS } from "../../../src/domain/team";
import { resolveLocalSupabaseEnv, type LocalSupabaseEnv } from "./supabase-env";

// Fictitious data only: these accounts exist solely in the local, throwaway Supabase stack.
export const PASSWORD = "e2e-password-1";
export const TEAM_NAME = "E2E Benjamín A";

export type Account = { email: string; displayName: string; password: string };

export const COACH_WITH_TEAM: Account = { email: "ana.e2e@club.test", displayName: "Ana E2E", password: PASSWORD };
export const COACH_WITHOUT_TEAM: Account = { email: "sin-equipo.e2e@club.test", displayName: "Sin Equipo E2E", password: PASSWORD };

export function localEnv(): LocalSupabaseEnv {
  return resolveLocalSupabaseEnv(process.env);
}

export function adminClient(env: LocalSupabaseEnv = localEnv()): SupabaseClient {
  return createClient(env.SUPABASE_URL, env.SUPABASE_SECRET_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

/** Creates the account, or resets password and ban when it already exists, so reruns start clean. */
export async function ensureCoach(admin: SupabaseClient, account: Account): Promise<string> {
  const created = await admin.auth.admin.createUser({
    email: account.email,
    password: account.password,
    email_confirm: true,
    user_metadata: { display_name: account.displayName },
  });
  if (created.data.user) return created.data.user.id;

  const { data, error } = await admin.auth.admin.listUsers({ perPage: 1000 });
  if (error) throw new Error(`Could not list users: ${error.message}`);
  const existing = data.users.find((user) => user.email === account.email);
  if (!existing) throw new Error(`Could not create ${account.email}: ${created.error?.message}`);
  const updated = await admin.auth.admin.updateUserById(existing.id, { password: account.password, ban_duration: "none" });
  if (updated.error) throw new Error(`Could not reset ${account.email}: ${updated.error.message}`);
  return existing.id;
}

/** The fixture team with `userId` as its only coach. */
export async function ensureTeamFor(admin: SupabaseClient, userId: string): Promise<void> {
  const found = await admin.from("teams").select("id").eq("name", TEAM_NAME).maybeSingle();
  if (found.error) throw new Error(`Could not read teams: ${found.error.message}`);
  let teamId = found.data?.id as string | undefined;
  if (!teamId) {
    const inserted = await admin.from("teams").insert({ name: TEAM_NAME, format: FORMAT_PRESETS.F7 }).select("id").single();
    if (inserted.error) throw new Error(`Could not create the team: ${inserted.error.message}`);
    teamId = inserted.data.id as string;
  }
  const membership = await admin.from("memberships").upsert({ team_id: teamId, user_id: userId }, { onConflict: "team_id,user_id" });
  if (membership.error) throw new Error(`Could not add the membership: ${membership.error.message}`);
}

export const ADMIN_ACCOUNT: Account = { email: "admin.e2e@club.test", displayName: "Admin E2E", password: PASSWORD };
