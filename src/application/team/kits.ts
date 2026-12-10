import type { Viewer } from "@/application/access/viewer";
import type { FieldError } from "@/domain/shared/field-error";
import { ok } from "@/domain/shared/result";
import { addKit, archiveKit, renameKit, type KitId } from "@/domain/team";

import { asTeamMember, invalidFields } from "./guard";
import type { KitWriteResult, TeamDeps, TeamDetails, TeamResult } from "./ports";
import { toDomainTeam } from "./team-settings";

type KitInput = { teamId: unknown; kitId: unknown };

const unknownKit = (kitId: unknown): FieldError => ({
  field: "kitId",
  code: "unknown-kit",
  ...(typeof kitId === "string" && { kitId }),
});

const duplicateName = (kitId: string): FieldError => ({ field: "kits.name", code: "duplicate", kitId });

/** A store-level duplicate (a race the domain check could not see) maps to the same closed error. */
function written(result: KitWriteResult, kitId: string): TeamResult<void> {
  return result.ok ? ok(undefined) : invalidFields(duplicateName(kitId));
}

/** Any member may add kits. A legacy team without kits gets its first one this way (SMU-6). */
export function addTeamKit(
  deps: TeamDeps,
  viewer: Viewer | null,
  input: { teamId: unknown; name: unknown },
): Promise<TeamResult<void>> {
  return asTeamMember(deps, viewer, input.teamId, async (details) => {
    const kit = { id: deps.newId(), name: input.name as string };
    const added = addKit(toDomainTeam(details), kit);
    if (!added.ok) return invalidFields(...added.error);
    return written(await deps.squad.addKit(details.id, { id: kit.id, name: (kit.name as string).trim() }), kit.id);
  });
}

export function renameTeamKit(
  deps: TeamDeps,
  viewer: Viewer | null,
  input: KitInput & { name: unknown },
): Promise<TeamResult<void>> {
  return asTeamMember(deps, viewer, input.teamId, async (details) => {
    const kitId = input.kitId as KitId;
    const renamed = renameKit(toDomainTeam(details), kitId, input.name as string);
    if (!renamed.ok) return invalidFields(...renamed.error);
    const name = renamed.value.kits.find((kit) => kit.id === kitId)?.name as string;
    return written(await deps.squad.renameKit(details.id, kitId, name), kitId);
  });
}

/** Archives a kit; the last active kit can never be archived (D-32). Its numbers are kept, hidden. */
export function archiveTeamKit(deps: TeamDeps, viewer: Viewer | null, input: KitInput): Promise<TeamResult<void>> {
  return asTeamMember(deps, viewer, input.teamId, async (details) => {
    const archived = archiveKit(toDomainTeam(details), input.kitId as KitId);
    if (!archived.ok) return invalidFields(...archived.error);
    await deps.squad.archiveKit(details.id, input.kitId as KitId);
    return ok(undefined);
  });
}

function archivedKitOf(details: TeamDetails, kitId: unknown) {
  return details.archivedKits.find((kit) => kit.id === kitId);
}

/** Brings an archived kit back; fails with `duplicate` when an active kit has taken its name meanwhile. */
export function restoreTeamKit(deps: TeamDeps, viewer: Viewer | null, input: KitInput): Promise<TeamResult<void>> {
  return asTeamMember(deps, viewer, input.teamId, async (details) => {
    const kit = archivedKitOf(details, input.kitId);
    if (kit === undefined) return invalidFields(unknownKit(input.kitId));
    const restored = addKit(toDomainTeam(details), kit);
    if (!restored.ok) return invalidFields(...restored.error);
    return written(await deps.squad.restoreKit(details.id, kit.id), kit.id);
  });
}

