import { randomUUID } from "node:crypto";

import { createClient } from "@supabase/supabase-js";

import type { MatchId } from "@/domain/match";
import { FORMAT_PRESETS } from "@/domain/team";
import type { QueryClient } from "@/infrastructure/supabase/query-types";

import { grantClubAdmin } from "../e2e/support/admin-bootstrap";
import { resolveLocalSupabaseEnv } from "../e2e/support/supabase-env";

// Fictitious data only, in the local throwaway stack. Every row of a run carries a unique tag and `cleanup`
// removes it afterwards (deleting a team cascades through its matches to events and guests).
const RUN = randomUUID().slice(0, 8);
const PASSWORD = "integration-password-1";
const env = resolveLocalSupabaseEnv(process.env);
const authOptions = { auth: { autoRefreshToken: false, persistSession: false } };

/** Service-role client: seeds and cleans data, bypassing RLS. Never used by the code under test. */
export const admin = createClient(env.SUPABASE_URL, env.SUPABASE_SECRET_KEY, authOptions);

export interface Coach {
  readonly userId: string;
  readonly teamId: string;
  /** The signed-in client, narrowed to the calls the adapters make (the generated client types stay out). */
  readonly client: QueryClient;
}

const created = { users: [] as string[], teams: [] as string[] };

/** A new team with `userId` as a member (service role). */
export async function createTeamFor(userId: string, label: string): Promise<string> {
  const team = await admin.from("teams").insert({ name: `IT ${label} ${randomUUID().slice(0, 6)} ${RUN}`, format: FORMAT_PRESETS.F7 }).select("id").single();
  if (team.error) throw new Error(`Could not create the team: ${team.error.message}`);
  const teamId = team.data.id as string;
  created.teams.push(teamId);

  const membership = await admin.from("memberships").insert({ team_id: teamId, user_id: userId });
  if (membership.error) throw new Error(`Could not add the membership: ${membership.error.message}`);
  return teamId;
}

/** A coach who is the only member of a fresh team, signed in with the publishable key (RLS applies). */
export async function createCoach(label: string): Promise<Coach> {
  const email = `it-${label}-${RUN}@club.test`;
  const user = await admin.auth.admin.createUser({ email, password: PASSWORD, email_confirm: true, user_metadata: { display_name: label } });
  if (!user.data.user) throw new Error(`Could not create ${email}`);
  created.users.push(user.data.user.id);
  const teamId = await createTeamFor(user.data.user.id, label);

  const session = createClient(env.SUPABASE_URL, env.SUPABASE_PUBLISHABLE_KEY, authOptions);
  const signedIn = await session.auth.signInWithPassword({ email, password: PASSWORD });
  if (signedIn.error) throw new Error(`Could not sign in ${email}`);
  return { userId: user.data.user.id, teamId, client: session as unknown as QueryClient };
}

/** A second coach of an existing team (`teamId`), signed in with the publishable key (RLS applies). */
export async function createTeammate(teamId: string, label: string): Promise<Pick<Coach, "userId" | "client">> {
  const email = `it-${label}-${RUN}@club.test`;
  const user = await admin.auth.admin.createUser({ email, password: PASSWORD, email_confirm: true, user_metadata: { display_name: label } });
  if (!user.data.user) throw new Error(`Could not create ${email}`);
  created.users.push(user.data.user.id);
  const membership = await admin.from("memberships").insert({ team_id: teamId, user_id: user.data.user.id });
  if (membership.error) throw new Error(`Could not add the membership: ${membership.error.message}`);

  const session = createClient(env.SUPABASE_URL, env.SUPABASE_PUBLISHABLE_KEY, authOptions);
  const signedIn = await session.auth.signInWithPassword({ email, password: PASSWORD });
  if (signedIn.error) throw new Error(`Could not sign in ${email}`);
  return { userId: user.data.user.id, client: session as unknown as QueryClient };
}

/** A client with the publishable key and no session: the `anon` role. */
export function createAnonClient(): QueryClient {
  return createClient(env.SUPABASE_URL, env.SUPABASE_PUBLISHABLE_KEY, authOptions) as unknown as QueryClient;
}

/** A club admin signed in with the publishable key (RLS applies), made admin as the production bootstrap does. */
export async function createClubAdmin(label: string): Promise<Pick<Coach, "userId" | "client">> {
  const email = `it-${label}-${RUN}@club.test`;
  const user = await admin.auth.admin.createUser({ email, password: PASSWORD, email_confirm: true, user_metadata: { display_name: label } });
  if (!user.data.user) throw new Error(`Could not create ${email}`);
  created.users.push(user.data.user.id);
  grantClubAdmin(user.data.user.id);

  const session = createClient(env.SUPABASE_URL, env.SUPABASE_PUBLISHABLE_KEY, authOptions);
  const signedIn = await session.auth.signInWithPassword({ email, password: PASSWORD });
  if (signedIn.error) throw new Error(`Could not sign in ${email}`);
  return { userId: user.data.user.id, client: session as unknown as QueryClient };
}

/** A team nobody belongs to (service role); an admin reaches it anyway. */
export async function createTeamWithoutMembers(label: string): Promise<string> {
  const team = await admin.from("teams").insert({ name: `IT ${label} ${randomUUID().slice(0, 6)} ${RUN}`, format: FORMAT_PRESETS.F7 }).select("id").single();
  if (team.error) throw new Error(`Could not create the team: ${team.error.message}`);
  created.teams.push(team.data.id as string);
  return team.data.id as string;
}

/** A calendar match of the team, created with the service role. */
export async function createMatch(teamId: string): Promise<MatchId> {
  const id = randomUUID();
  const inserted = await admin
    .from("matches")
    .insert({ id, team_id: teamId, opponent: "Integration FC", is_home: true, match_date: "2026-12-20", format: FORMAT_PRESETS.F7 });
  if (inserted.error) throw new Error(`Could not create the match: ${inserted.error.message}`);
  return id;
}

/** Removes every team and user this run created. */
export async function cleanup(): Promise<void> {
  for (const id of created.teams) {
    // Memberships do not cascade from teams; everything else (matches, events, guests) does.
    await admin.from("memberships").delete().eq("team_id", id);
    const removed = await admin.from("teams").delete().eq("id", id);
    if (removed.error) throw new Error(`Cleanup failed: ${removed.error.code}`);
  }
  for (const id of created.users) await admin.auth.admin.deleteUser(id);
}
