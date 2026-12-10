import { err, ok, type Result } from "@/domain/shared/result";

import type { TeamDirectory } from "./ports";
import type { TeamSummary } from "./team-summary";
import type { Viewer } from "./viewer";

export interface ListMyTeamsDeps {
  readonly directory: TeamDirectory;
}

/** "My teams" for any user, admin or not: the teams where they hold a membership (TA-4). */
export async function listMyTeams(
  deps: ListMyTeamsDeps,
  viewer: Viewer | null,
): Promise<Result<TeamSummary[], "unauthenticated">> {
  if (viewer === null) return err("unauthenticated");
  return ok(await deps.directory.listMine(viewer.userId));
}
