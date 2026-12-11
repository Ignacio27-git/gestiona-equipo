// @vitest-environment node
import { randomUUID } from "node:crypto";

import { createClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { describeEventStoreContract } from "@/application/match/event-store.contract";
import type { MatchId } from "@/domain/match";
import { FORMAT_PRESETS } from "@/domain/team";
import { createMatchEventStore } from "@/infrastructure/supabase/match-event-store";
import type { QueryClient } from "@/infrastructure/supabase/query-types";

import { resolveLocalSupabaseEnv } from "../e2e/support/supabase-env";

// Fictitious data only, in the local throwaway stack. Every row of this run carries a unique tag and is removed
// afterwards (deleting a team cascades through its matches to events and guests).
const RUN = randomUUID().slice(0, 8);
const PASSWORD = "integration-password-1";
const env = resolveLocalSupabaseEnv(process.env);
const authOptions = { auth: { autoRefreshToken: false, persistSession: false } };
const admin = createClient(env.SUPABASE_URL, env.SUPABASE_SECRET_KEY, authOptions);

interface Coach {
  readonly userId: string;
  readonly teamId: string;
  /** The signed-in client, narrowed to the calls the adapters make (the generated client types stay out). */
  readonly client: QueryClient;
}

const created = { users: [] as string[], teams: [] as string[] };

/** A coach who is the only member of a fresh team, signed in with the publishable key (RLS applies). */
async function createCoach(label: string): Promise<Coach> {
  const email = `it-${label}-${RUN}@club.test`;
  const user = await admin.auth.admin.createUser({ email, password: PASSWORD, email_confirm: true, user_metadata: { display_name: label } });
  if (!user.data.user) throw new Error(`Could not create ${email}`);
  created.users.push(user.data.user.id);

  const team = await admin.from("teams").insert({ name: `IT ${label} ${RUN}`, format: FORMAT_PRESETS.F7 }).select("id").single();
  if (team.error) throw new Error(`Could not create the team: ${team.error.message}`);
  const teamId = team.data.id as string;
  created.teams.push(teamId);

  const membership = await admin.from("memberships").insert({ team_id: teamId, user_id: user.data.user.id });
  if (membership.error) throw new Error(`Could not add the membership: ${membership.error.message}`);

  const session = createClient(env.SUPABASE_URL, env.SUPABASE_PUBLISHABLE_KEY, authOptions);
  const signedIn = await session.auth.signInWithPassword({ email, password: PASSWORD });
  if (signedIn.error) throw new Error(`Could not sign in ${email}`);
  return { userId: user.data.user.id, teamId, client: session as unknown as QueryClient };
}

async function createMatch(teamId: string): Promise<MatchId> {
  const id = randomUUID();
  const inserted = await admin
    .from("matches")
    .insert({ id, team_id: teamId, opponent: "Integration FC", is_home: true, match_date: "2026-12-20", format: FORMAT_PRESETS.F7 });
  if (inserted.error) throw new Error(`Could not create the match: ${inserted.error.message}`);
  return id;
}

let coach: Promise<Coach>;
let stranger: Promise<Coach>;

beforeAll(async () => {
  coach = createCoach("coach");
  stranger = createCoach("stranger");
  await Promise.all([coach, stranger]);
});

afterAll(async () => {
  for (const id of created.teams) {
    // Memberships do not cascade from teams; everything else (matches, events, guests) does.
    await admin.from("memberships").delete().eq("team_id", id);
    const removed = await admin.from("teams").delete().eq("id", id);
    if (removed.error) throw new Error(`Cleanup failed: ${removed.error.code}`);
  }
  for (const id of created.users) await admin.auth.admin.deleteUser(id);
});

describeEventStoreContract("supabase event store", async () => {
  const { client, teamId } = await coach;
  return {
    store: createMatchEventStore(client),
    matchIds: [await createMatch(teamId), await createMatch(teamId)],
    unknownMatchId: randomUUID(),
  };
});

describe("supabase event store under RLS and concurrency", () => {
  it("assigns distinct, gapless sequences to concurrent appends", async () => {
    const { client, teamId } = await coach;
    const store = createMatchEventStore(client);
    const matchId = await createMatch(teamId);

    const results = await Promise.all(
      [1, 2, 3, 4, 5].map((n) => store.append(matchId, { id: `c${n}`, at: n * 1_000, type: "clock-paused" })),
    );

    expect(results.every((result) => result.ok)).toBe(true);
    const listed = await store.list(matchId);
    expect(listed.map((record) => record.sequence)).toEqual([1, 2, 3, 4, 5]);
    expect(new Set(listed.map((record) => record.id)).size).toBe(5);
  });

  it("refuses to append to, and shows nothing of, a match of another team", async () => {
    const owner = await coach;
    const matchId = await createMatch(owner.teamId);
    await createMatchEventStore(owner.client).append(matchId, { id: "e1", at: 1_000, type: "period-started" });

    const outsider = createMatchEventStore((await stranger).client);

    await expect(outsider.append(matchId, { id: "x1", at: 2_000, type: "clock-paused" })).rejects.toThrow("Could not append the event");
    expect(await outsider.list(matchId)).toEqual([]);
    expect(await createMatchEventStore(owner.client).list(matchId)).toEqual([{ id: "e1", at: 1_000, type: "period-started", sequence: 1 }]);
  });
});
