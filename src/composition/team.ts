import "server-only";

import { cookies } from "next/headers";

import type { Viewer } from "@/application/access/viewer";
import { addTeamKit, archiveTeamKit, renameTeamKit, restoreTeamKit } from "@/application/team/kits";
import type { TeamDeps } from "@/application/team/ports";
import {
  archiveSquadPlayer,
  getSquadPlayer,
  listArchivedPlayers,
  listSquad,
  movePlayer,
  restoreSquadPlayer,
  saveSquadPlayer,
} from "@/application/team/squad";
import { loadTeam, saveTeamSettings } from "@/application/team/team-settings";
import { readSupabaseEnv } from "@/infrastructure/supabase/env";
import { createSessionClient } from "@/infrastructure/supabase/server-client";
import { createSquadStore } from "@/infrastructure/supabase/squad-store";
import { createTeamStore } from "@/infrastructure/supabase/team-store";
import { createViewerSource } from "@/infrastructure/supabase/viewer";

interface TeamRequest {
  readonly viewer: Viewer | null;
  readonly deps: TeamDeps;
}

/**
 * Everything a team-management action needs for this request: one session client, so RLS decides what the
 * viewer sees and writes, and fresh uuids for new kits and players.
 */
async function teamRequest(): Promise<TeamRequest> {
  // Cookies first: during `next build` they mark the route dynamic before any variable is read.
  const cookieStore = await cookies();
  const client = createSessionClient(readSupabaseEnv(), cookieStore);
  const viewer = await createViewerSource(client).current();
  return {
    viewer,
    deps: { team: createTeamStore(client), squad: createSquadStore(client), newId: () => crypto.randomUUID() },
  };
}

export async function teamDetailsFor(teamId: unknown) {
  const { viewer, deps } = await teamRequest();
  return loadTeam(deps, viewer, teamId);
}

export async function saveTeamSettingsAs(input: Parameters<typeof saveTeamSettings>[2]) {
  const { viewer, deps } = await teamRequest();
  return saveTeamSettings(deps, viewer, input);
}

export async function addKitToTeam(input: Parameters<typeof addTeamKit>[2]) {
  const { viewer, deps } = await teamRequest();
  return addTeamKit(deps, viewer, input);
}

export async function renameKitOfTeam(input: Parameters<typeof renameTeamKit>[2]) {
  const { viewer, deps } = await teamRequest();
  return renameTeamKit(deps, viewer, input);
}

export async function archiveKitOfTeam(input: Parameters<typeof archiveTeamKit>[2]) {
  const { viewer, deps } = await teamRequest();
  return archiveTeamKit(deps, viewer, input);
}

export async function restoreKitOfTeam(input: Parameters<typeof restoreTeamKit>[2]) {
  const { viewer, deps } = await teamRequest();
  return restoreTeamKit(deps, viewer, input);
}

export async function listTeamSquad(input: Parameters<typeof listSquad>[2]) {
  const { viewer, deps } = await teamRequest();
  return listSquad(deps, viewer, input);
}

export async function listTeamArchivedPlayers(input: Parameters<typeof listArchivedPlayers>[2]) {
  const { viewer, deps } = await teamRequest();
  return listArchivedPlayers(deps, viewer, input);
}

export async function squadPlayerFor(input: Parameters<typeof getSquadPlayer>[2]) {
  const { viewer, deps } = await teamRequest();
  return getSquadPlayer(deps, viewer, input);
}

export async function savePlayerToSquad(input: Parameters<typeof saveSquadPlayer>[2]) {
  const { viewer, deps } = await teamRequest();
  return saveSquadPlayer(deps, viewer, input);
}

export async function archivePlayerOfSquad(input: Parameters<typeof archiveSquadPlayer>[2]) {
  const { viewer, deps } = await teamRequest();
  return archiveSquadPlayer(deps, viewer, input);
}

export async function restorePlayerOfSquad(input: Parameters<typeof restoreSquadPlayer>[2]) {
  const { viewer, deps } = await teamRequest();
  return restoreSquadPlayer(deps, viewer, input);
}

export async function movePlayerInSquad(input: Parameters<typeof movePlayer>[2]) {
  const { viewer, deps } = await teamRequest();
  return movePlayer(deps, viewer, input);
}
