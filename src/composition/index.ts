import "server-only";

import { listMyTeams, type MyTeams } from "@/application/access/list-my-teams";
import { login, logout } from "@/application/access/login";
import type { SignInError } from "@/application/access/ports";
import type { TeamSummary } from "@/application/access/team-summary";
import type { Viewer } from "@/application/access/viewer";
import type { Result } from "@/domain/shared/result";

import { createRequestAccess } from "./session";

export type { MyTeams, SignInError, TeamSummary, Viewer };

/** Who is making this request, verified with the Auth server; `null` means nobody. */
export async function currentViewer(): Promise<Viewer | null> {
  return (await createRequestAccess()).viewers.current();
}

/** The signed-in user's teams (memberships only, admins included) and whether they are the club admin; `unauthenticated` without a session. */
export async function myTeams(): Promise<Result<MyTeams, "unauthenticated">> {
  const access = await createRequestAccess();
  return listMyTeams({ directory: access.directory }, await access.viewers.current());
}

export async function signInWithPassword(input: {
  email: unknown;
  password: unknown;
}): Promise<Result<void, SignInError>> {
  return login({ authenticator: (await createRequestAccess()).authenticator }, input);
}

export async function signOutCurrentUser(): Promise<void> {
  await logout({ authenticator: (await createRequestAccess()).authenticator });
}

export {
  assignCoachToTeam,
  createCoachAccount,
  createRfafTeam,
  createTeamFromPreset,
  deactivateCoachAccount,
  importRfafTeam,
  listAllTeams,
  listCoachAccounts,
  previewRfafTeam,
  reactivateCoachAccount,
  refreshRfafTeam,
  removeCoachFromTeam,
  resetCoachAccountPassword,
  rfafSourceStatus,
  teamAssignmentsFor,
} from "./admin";

export {
  addKitToTeam,
  archiveKitOfTeam,
  archivePlayerOfSquad,
  listTeamArchivedPlayers,
  listTeamSquad,
  movePlayerInSquad,
  renameKitOfTeam,
  restoreKitOfTeam,
  restorePlayerOfSquad,
  savePlayerToSquad,
  saveTeamSettingsAs,
  squadPlayerFor,
  teamDetailsFor,
} from "./team";
export {
  addGuestAs,
  archiveMatchOf,
  calendarFor,
  claimRecordingAs,
  liveMatchFor,
  matchFor,
  matchReportFor,
  pushEventsAs,
  recordLiveEventAs,
  releaseRecordingAs,
  restoreMatchOf,
  saveMatchAs,
  takeOverRecordingAs,
  teamSeasonStatsFor,
} from "./match";
export {
  createFamilyLinkAs,
  deactivateFamilyLinkAs,
  familyCalendarFor,
  familyLinkStatusFor,
  regenerateFamilyLinkAs,
} from "./family";
export type { FamilyCalendarView } from "@/application/family/family-calendar";
export type { FamilyLinkFailure, FamilyLinkResult, FamilyLinkStatus, IssuedFamilyLink } from "@/application/family/ports";
export type { LiveMatchData } from "@/application/match/live-match";
export type { LiveFailure, LiveResult } from "@/application/match/live-ports";
export type { PushBatchResult } from "@/application/match/push-events";
export type { ClaimResponse } from "@/application/match/recording-claim";
export type { MinutesReport, MinutesReportResult } from "@/application/match/minutes-report";
export type { CalendarView } from "@/application/match/list-calendar";
export type { MatchView } from "@/application/match/get-match";
export type { TeamSeasonStatsView } from "@/application/stats/team-season-stats";
export type { Squad, NumberClash, SavedPlayer } from "@/application/team/squad";
export type { TeamDetails, TeamFailure, TeamResult } from "@/application/team/ports";
