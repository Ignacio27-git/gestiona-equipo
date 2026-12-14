import "server-only";

import { cookies } from "next/headers";

import type { Viewer } from "@/application/access/viewer";
import { addGuest } from "@/application/match/guests";
import { archiveMatch } from "@/application/match/archive-match";
import { getMatch } from "@/application/match/get-match";
import { listCalendar } from "@/application/match/list-calendar";
import type { LiveMatchDeps } from "@/application/match/live-ports";
import { getMatchReport } from "@/application/match/match-report";
import { loadLiveMatch, recordLiveEvent } from "@/application/match/live-match";
import type { MatchDeps } from "@/application/match/ports";
import { restoreMatch } from "@/application/match/restore-match";
import { saveMatch } from "@/application/match/save-match";
import { ok } from "@/domain/shared/result";
import { createMatchEventStore } from "@/infrastructure/supabase/match-event-store";
import { createMatchGuestStore } from "@/infrastructure/supabase/match-guest-store";
import { createMatchStore } from "@/infrastructure/supabase/match-store";
import { readSupabaseEnv } from "@/infrastructure/supabase/env";
import { createSessionClient } from "@/infrastructure/supabase/server-client";
import { createSquadStore } from "@/infrastructure/supabase/squad-store";
import { createTeamStore } from "@/infrastructure/supabase/team-store";
import { createViewerSource } from "@/infrastructure/supabase/viewer";

interface MatchRequest<D extends MatchDeps = MatchDeps> {
  readonly viewer: Viewer | null;
  readonly deps: D;
}

/**
 * Everything a match action needs for this request: one session client, so RLS decides what the viewer sees
 * and writes, fresh uuids for new matches and the system clock (the only place a real clock is read).
 */
async function matchRequest(): Promise<MatchRequest> {
  const { viewer, deps } = await liveRequest();
  return { viewer, deps };
}

/** `matchRequest` plus the live-match ports (event log, guests, squad), all over the same session client. */
async function liveRequest(): Promise<MatchRequest<LiveMatchDeps>> {
  // Cookies first: during `next build` they mark the route dynamic before any variable is read.
  const cookieStore = await cookies();
  const client = createSessionClient(readSupabaseEnv(), cookieStore);
  const viewer = await createViewerSource(client).current();
  return {
    viewer,
    deps: {
      team: createTeamStore(client),
      matches: createMatchStore(client),
      events: createMatchEventStore(client),
      guests: createMatchGuestStore(client),
      squad: createSquadStore(client),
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

/**
 * The live match of one team: frozen format, event log, squad and guests (R4.1), stamped with the instant it was
 * read (`renderedAt`, the system clock) so the first render and the client agree on the time (no hydration mismatch).
 */
export async function liveMatchFor(input: Parameters<typeof loadLiveMatch>[2]) {
  const { viewer, deps } = await liveRequest();
  const loaded = await loadLiveMatch(deps, viewer, input);
  return loaded.ok ? ok({ ...loaded.value, renderedAt: deps.clock.now() }) : loaded;
}

/** The minutes report of one match (archived or not); `not-ended` until every period of its format has been played. */
export async function matchReportFor(input: Parameters<typeof getMatchReport>[2]) {
  const { viewer, deps } = await liveRequest();
  return getMatchReport(deps, viewer, input);
}

/** Appends one event of a live match and returns the fresh log. */
export async function recordLiveEventAs(input: Parameters<typeof recordLiveEvent>[2]) {
  const { viewer, deps } = await liveRequest();
  return recordLiveEvent(deps, viewer, input);
}

/** Adds a guest to a match; only before kickoff (the use case enforces it). */
export async function addGuestAs(input: Parameters<typeof addGuest>[2]) {
  const { viewer, deps } = await liveRequest();
  return addGuest(deps, viewer, input);
}
