import "server-only";

import { cookies } from "next/headers";

import type { Viewer } from "@/application/access/viewer";
import { archiveMatch } from "@/application/match/archive-match";
import { getMatch } from "@/application/match/get-match";
import { listCalendar } from "@/application/match/list-calendar";
import type { MatchDeps } from "@/application/match/ports";
import { restoreMatch } from "@/application/match/restore-match";
import { saveMatch } from "@/application/match/save-match";
import { createMatchStore } from "@/infrastructure/supabase/match-store";
import { readSupabaseEnv } from "@/infrastructure/supabase/env";
import { createSessionClient } from "@/infrastructure/supabase/server-client";
import { createTeamStore } from "@/infrastructure/supabase/team-store";
import { createViewerSource } from "@/infrastructure/supabase/viewer";

interface MatchRequest {
  readonly viewer: Viewer | null;
  readonly deps: MatchDeps;
}

/**
 * Everything a match action needs for this request: one session client, so RLS decides what the viewer sees
 * and writes, fresh uuids for new matches and the system clock (the only place a real clock is read).
 */
async function matchRequest(): Promise<MatchRequest> {
  const client = createSessionClient(readSupabaseEnv(), await cookies());
  const viewer = await createViewerSource(client).current();
  return {
    viewer,
    deps: {
      team: createTeamStore(client),
      matches: createMatchStore(client),
      newId: () => crypto.randomUUID(),
      clock: { now: () => Date.now() },
    },
  };
}

export async function calendarFor(teamId: unknown) {
  const { viewer, deps } = await matchRequest();
  return listCalendar(deps, viewer, teamId);
}

export async function matchFor(input: Parameters<typeof getMatch>[2]) {
  const { viewer, deps } = await matchRequest();
  return getMatch(deps, viewer, input);
}

export async function saveMatchAs(input: Parameters<typeof saveMatch>[2]) {
  const { viewer, deps } = await matchRequest();
  return saveMatch(deps, viewer, input);
}

export async function archiveMatchOf(input: Parameters<typeof archiveMatch>[2]) {
  const { viewer, deps } = await matchRequest();
  return archiveMatch(deps, viewer, input);
}

export async function restoreMatchOf(input: Parameters<typeof restoreMatch>[2]) {
  const { viewer, deps } = await matchRequest();
  return restoreMatch(deps, viewer, input);
}
