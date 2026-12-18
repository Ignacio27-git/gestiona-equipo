import "server-only";

import { createHash } from "node:crypto";

import { cookies } from "next/headers";

import type { AdminDeps } from "@/application/access/admin-ports";
import {
  createCoach,
  deactivateCoach,
  listCoaches,
  reactivateCoach,
  resetCoachPassword,
} from "@/application/access/coach-accounts";
import { assignCoach, createTeam, listTeams, removeCoach, teamAssignments } from "@/application/access/team-admin";
import type { Viewer } from "@/application/access/viewer";
import { importTeamFromSource, teamSourceStatus } from "@/application/importer/team-import";
import { createTeamFromSource, previewTeamImport } from "@/application/importer/team-onboarding";
import { confirmTeamRefresh, previewTeamRefresh } from "@/application/importer/team-refresh";
import { rfafSourceValidator } from "@/infrastructure/rfaf";
import { createAdminAuthClient } from "@/infrastructure/supabase/admin";
import { createCoachAccounts, type AdminAuthClient } from "@/infrastructure/supabase/coach-accounts";
import { readSupabaseEnv } from "@/infrastructure/supabase/env";
import { createMemberships } from "@/infrastructure/supabase/memberships";
import { createSessionClient, type SessionClient } from "@/infrastructure/supabase/server-client";
import { createTeamCatalog } from "@/infrastructure/supabase/team-catalog";
import { createTeamImportStore } from "@/infrastructure/supabase/team-import-store";
import { createTeamSourceState } from "@/infrastructure/supabase/team-source-state";
import { createTeamSourceStore } from "@/infrastructure/supabase/team-source-store";
import { createViewerSource } from "@/infrastructure/supabase/viewer";

import { createRfafImporter } from "./rfaf";

interface AdminRequest {
  readonly viewer: Viewer | null;
  readonly deps: AdminDeps;
  /** The admin's own session client: the source and import stores run under it, so RLS applies. */
  readonly client: SessionClient;
}

/**
 * Everything an admin action needs for this request. The viewer is verified with the Auth server first
 * (CA-1), and the secret-key client is built lazily and once: a request that is refused, or that only
 * reads teams, never even reads the secret key (CA-2).
 */
async function adminRequest(): Promise<AdminRequest> {
  // Cookies first: during `next build` they mark the route dynamic before any variable is read.
  const cookieStore = await cookies();
  const client = createSessionClient(readSupabaseEnv(), cookieStore);
  const viewer = await createViewerSource(client).current();

  let secretClient: AdminAuthClient | undefined;
  const deps: AdminDeps = {
    accounts: createCoachAccounts({ admin: () => (secretClient ??= createAdminAuthClient()), data: client }),
    teams: createTeamCatalog(client),
    memberships: createMemberships(client),
  };
  return { viewer, deps, client };
}

export async function listCoachAccounts() {
  const { viewer, deps } = await adminRequest();
  return listCoaches(deps, viewer);
}

export async function createCoachAccount(input: { email: unknown; displayName: unknown; password: unknown }) {
  const { viewer, deps } = await adminRequest();
  return createCoach(deps, viewer, input);
}

export async function resetCoachAccountPassword(input: { userId: unknown; password: unknown }) {
  const { viewer, deps } = await adminRequest();
  return resetCoachPassword(deps, viewer, input);
}

export async function deactivateCoachAccount(input: { userId: unknown }) {
  const { viewer, deps } = await adminRequest();
  return deactivateCoach(deps, viewer, input);
}

export async function reactivateCoachAccount(input: { userId: unknown }) {
  const { viewer, deps } = await adminRequest();
  return reactivateCoach(deps, viewer, input);
}

export async function listAllTeams() {
  const { viewer, deps } = await adminRequest();
  return listTeams(deps, viewer);
}

export async function createTeamFromPreset(input: { name: unknown; preset: unknown; kitName: unknown }) {
  const { viewer, deps } = await adminRequest();
  return createTeam(deps, viewer, input);
}

export async function teamAssignmentsFor(teamId: unknown) {
  const { viewer, deps } = await adminRequest();
  return teamAssignments(deps, viewer, teamId);
}

export async function assignCoachToTeam(input: { teamId: unknown; userId: unknown }) {
  const { viewer, deps } = await adminRequest();
  return assignCoach(deps, viewer, input);
}

export async function removeCoachFromTeam(input: { teamId: unknown; userId: unknown }) {
  const { viewer, deps } = await adminRequest();
  return removeCoach(deps, viewer, input);
}

/** Admin only: validates both links, then one import (team page and calendar page). Nothing is stored. */
export async function previewRfafTeam(input: { calendarUrl: unknown; teamUrl: unknown }) {
  const { viewer } = await adminRequest();
  // The importer is only a recipe until an import starts, so a refused request builds nothing.
  return previewTeamImport({ validator: rfafSourceValidator, importer: createRfafImporter() }, viewer, input);
}

/** Admin only: creates team, first kit and source links together, without any request to the RFAF. */
export async function createRfafTeam(input: {
  name: unknown;
  preset: unknown;
  kitName: unknown;
  calendarUrl: unknown;
  teamUrl: unknown;
}) {
  const { viewer, deps } = await adminRequest();
  return createTeamFromSource({ validator: rfafSourceValidator, teams: deps.teams }, viewer, input);
}

/** Admin only: does the team already have its RFAF links? Decides between the confirmation and the links form. */
export async function rfafSourceStatus(teamId: unknown) {
  const { viewer, client } = await adminRequest();
  return teamSourceStatus({ sources: createTeamSourceStore(client) }, viewer, teamId);
}

/**
 * Admin only: one RFAF import for the team, then one transactional write of the new players and matches.
 * A team without stored links posts both; stored links always win. Nothing of the source is returned
 * except counts (D-45).
 */
export async function importRfafTeam(input: { teamId: unknown; calendarUrl?: unknown; teamUrl?: unknown }) {
  const { viewer, deps, client } = await adminRequest();
  return importTeamFromSource(
    {
      validator: rfafSourceValidator,
      importer: createRfafImporter(),
      teams: deps.teams,
      sources: createTeamSourceStore(client),
      imports: createTeamImportStore(client),
    },
    viewer,
    input,
  );
}

/**
 * Admin only: refresh a team from the RFAF links it already stores. `preview` fetches once and returns the plan
 * (additions, links, warnings) with an opaque fingerprint, writing nothing. `confirm` fetches again, recomputes
 * under the current rows and applies only when the fingerprint of the writes is unchanged; the client sends
 * nothing but the team id and that fingerprint (D-45). The importer is a recipe until a fetch starts.
 */
export async function refreshRfafTeam(input: { teamId: unknown; step: "preview" | "confirm"; fingerprint?: unknown }) {
  const { viewer, deps, client } = await adminRequest();
  const refreshDeps = {
    importer: createRfafImporter(),
    teams: deps.teams,
    sources: createTeamSourceStore(client),
    state: createTeamSourceState(client),
    imports: createTeamImportStore(client),
    digest: (text: string) => createHash("sha256").update(text).digest("hex"),
  };
  return input.step === "confirm"
    ? confirmTeamRefresh(refreshDeps, viewer, { teamId: input.teamId, fingerprint: input.fingerprint })
    : previewTeamRefresh(refreshDeps, viewer, { teamId: input.teamId });
}
