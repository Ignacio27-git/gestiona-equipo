import type { Viewer } from "@/application/access/viewer";
import { asTeamMember } from "@/application/team/guard";
import { err, ok } from "@/domain/shared/result";

import type { FamilyLinkDeps, FamilyLinkResult, FamilyLinkStatus, IssuedFamilyLink } from "./ports";

/** Whether the team has a link and when it was made or rotated; any member or the club admin may ask (FL-6). */
export function familyLinkStatus(
  deps: FamilyLinkDeps,
  viewer: Viewer | null,
  teamId: unknown,
): Promise<FamilyLinkResult<FamilyLinkStatus>> {
  return asTeamMember<FamilyLinkStatus, never>(deps, viewer, teamId, async (team) => {
    const record = await deps.links.status(team.id);
    if (record === null) return ok({ active: false });
    return ok({ active: true, createdAt: record.createdAt, rotatedAt: record.rotatedAt });
  });
}

/**
 * Opt-in (FL-1): issues a token, stores only its hash and hands the plaintext back once. A team that already
 * has a link answers `exists` and discloses nothing (FL-2).
 */
export function createFamilyLink(
  deps: FamilyLinkDeps,
  viewer: Viewer | null,
  teamId: unknown,
): Promise<FamilyLinkResult<IssuedFamilyLink>> {
  return asTeamMember<IssuedFamilyLink, { kind: "exists" }>(deps, viewer, teamId, async (team) => {
    const token = deps.tokens.issue();
    const outcome = await deps.links.create(team.id, deps.tokens.hash(token));
    return outcome === "exists" ? err({ kind: "exists" }) : ok({ token });
  });
}

/** Replaces the token once the confirmation is explicit; the old token stops working at once (FL-7). */
export function regenerateFamilyLink(
  deps: FamilyLinkDeps,
  viewer: Viewer | null,
  teamId: unknown,
  confirmed: boolean,
): Promise<FamilyLinkResult<IssuedFamilyLink>> {
  return asTeamMember<IssuedFamilyLink, { kind: "missing" } | { kind: "unconfirmed" }>(
    deps,
    viewer,
    teamId,
    async (team) => {
      if (!confirmed) return err({ kind: "unconfirmed" });
      const token = deps.tokens.issue();
      const outcome = await deps.links.rotate(team.id, deps.tokens.hash(token));
      return outcome === "missing" ? err({ kind: "missing" }) : ok({ token });
    },
  );
}

/** Deletes the link once the confirmation is explicit; the team is back to the "no link" state (FL-8). */
export function deactivateFamilyLink(
  deps: FamilyLinkDeps,
  viewer: Viewer | null,
  teamId: unknown,
  confirmed: boolean,
): Promise<FamilyLinkResult<void>> {
  return asTeamMember<void, { kind: "unconfirmed" }>(deps, viewer, teamId, async (team) => {
    if (!confirmed) return err({ kind: "unconfirmed" });
    await deps.links.remove(team.id);
    return ok(undefined);
  });
}
