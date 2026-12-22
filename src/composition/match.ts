import "server-only";

import { cookies } from "next/headers";

import type { Viewer } from "@/application/access/viewer";
import { addGuest } from "@/application/match/guests";
import { archiveMatch } from "@/application/match/archive-match";
import { getMatch } from "@/application/match/get-match";
import { listCalendar } from "@/application/match/list-calendar";
import { pushEvents } from "@/application/match/push-events";
import {
  claimRecording,
  releaseRecording,
  takeOverRecording,
  type ClaimDeps,
  type RecordingFence,
} from "@/application/match/recording-claim";
import { getMatchReport } from "@/application/match/match-report";
import { loadLiveMatch, recordLiveEvent } from "@/application/match/live-match";
import type { MatchDeps } from "@/application/match/ports";
import { restoreMatch } from "@/application/match/restore-match";
import { saveMatch } from "@/application/match/save-match";
import { getTeamSeasonStats } from "@/application/stats/team-season-stats";
import { ok } from "@/domain/shared/result";
import { createMatchEventStore } from "@/infrastructure/supabase/match-event-store";
import { createMatchGuestStore } from "@/infrastructure/supabase/match-guest-store";
import { createMatchStore } from "@/infrastructure/supabase/match-store";
import { createRecordingClaimStore } from "@/infrastructure/supabase/recording-claim-store";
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

/**
 * `matchRequest` plus the live-match ports (event log, guests, squad), all over the same session client. A `fence`
 * (the device's claim token) goes into this request's event store only, so the server checks it with every append
 * (MRC-5); the port itself stays the same.
 */
async function liveRequest(fence?: RecordingFence): Promise<MatchRequest<ClaimDeps>> {
  // Cookies first: during `next build` they mark the route dynamic before any variable is read.
  const cookieStore = await cookies();
  const client = createSessionClient(readSupabaseEnv(), cookieStore);
  const viewer = await createViewerSource(client).current();
  return {
    viewer,
    deps: {
      team: createTeamStore(client),
      matches: createMatchStore(client),
      events: createMatchEventStore(client, fence),
      claims: createRecordingClaimStore(client),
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

/**
 * The season table of one team: every finished match projected from its events under the caller's session (RLS
 * decides what is visible; no secret key). The clock is the system clock, which only matters for a match in play.
 */
export async function teamSeasonStatsFor(input: Parameters<typeof getTeamSeasonStats>[2]) {
  const { viewer, deps } = await liveRequest();
  return getTeamSeasonStats(deps, viewer, input);
}

/** Appends one event of a live match and returns the fresh log; `fence` is the device's claim token, when it has one. */
export async function recordLiveEventAs(input: Parameters<typeof recordLiveEvent>[2] & { readonly fence?: RecordingFence }) {
  const { fence, ...event } = input;
  const { viewer, deps } = await liveRequest(fence);
  return recordLiveEvent(deps, viewer, event);
}

/** Uploads a batch of pending events (ES-1) through the fenced store: one outcome per event. */
export async function pushEventsAs(input: Parameters<typeof pushEvents>[2] & { readonly fence?: RecordingFence }) {
  const { fence, ...batch } = input;
  const { viewer, deps } = await liveRequest(fence);
  return pushEvents(deps, viewer, batch);
}

/** Opening /directo online: takes the recording claim of the match for this device (MRC-2). */
export async function claimRecordingAs(input: Parameters<typeof claimRecording>[2]) {
  const { viewer, deps } = await liveRequest();
  return claimRecording(deps, viewer, input);
}

/** A confirmed takeover of the claim (MRC-4). */
export async function takeOverRecordingAs(input: Parameters<typeof takeOverRecording>[2]) {
  const { viewer, deps } = await liveRequest();
  return takeOverRecording(deps, viewer, input);
}

/** Gives the claim up once the match has ended and everything is uploaded (MRC-7). */
export async function releaseRecordingAs(input: Parameters<typeof releaseRecording>[2]) {
  const { viewer, deps } = await liveRequest();
  return releaseRecording(deps, viewer, input);
}

/** Adds a guest to a match; only before kickoff (the use case enforces it). */
export async function addGuestAs(input: Parameters<typeof addGuest>[2]) {
  const { viewer, deps } = await liveRequest();
  return addGuest(deps, viewer, input);
}
