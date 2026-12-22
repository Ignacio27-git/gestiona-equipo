import { err, ok, type Result } from "@/domain/shared/result";

import type { TeamDirectory } from "./ports";
import type { TeamSummary } from "./team-summary";
import type { Viewer } from "./viewer";

export interface ListMyTeamsDeps {
  readonly directory: TeamDirectory;
}

export interface MyTeams {
  readonly teams: TeamSummary[];
  /** Only decides whether the entry link shows; admin routes still guard themselves (CA-1). */
  readonly isClubAdmin: boolean;
}

/** "My teams" for any user, admin or not: the teams where they hold a membership (TA-4), plus the admin flag. */
export async function listMyTeams(
  deps: ListMyTeamsDeps,
  viewer: Viewer | null,
): Promise<Result<MyTeams, "unauthenticated">> {
  if (viewer === null) return err("unauthenticated");
  return ok({ teams: await deps.directory.listMine(viewer.userId), isClubAdmin: viewer.isClubAdmin });
}
