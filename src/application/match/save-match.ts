import { parseUuid } from "@/application/access/admin-guard";
import type { Viewer } from "@/application/access/viewer";
import { asTeamMember, invalidFields } from "@/application/team/guard";
import type { TeamDetails, TeamResult } from "@/application/team/ports";
import { createMatch, validateLocalDate, validateLocalTime, type Match } from "@/domain/match";
import type { FieldError } from "@/domain/shared/field-error";
import { err, ok } from "@/domain/shared/result";
import { trimmedOrNull } from "@/domain/shared/text-fields";
import { resolveMatchFormat, type MatchFormat, type MatchFormatOverride } from "@/domain/team";

import { madridToUtc } from "./madrid-time";
import type { MatchDeps } from "./ports";

/**
 * What the form submits. Everything is `unknown` on purpose: the domain validates and answers with closed
 * codes. `matchId` present means edit; absent means create. Only the D-09 format fields can be overridden.
 */
export interface SaveMatchInput {
  readonly teamId: unknown;
  readonly matchId?: unknown;
  readonly opponent: unknown;
  readonly isHome: unknown;
  /** Madrid-local `YYYY-MM-DD`. */
  readonly date: unknown;
  /** Madrid-local `HH:mm`; blank or absent means the time is still to be confirmed. */
  readonly time?: unknown;
  readonly kitId?: unknown;
  readonly round?: unknown;
  readonly competition?: unknown;
  readonly format?: { playersOnField?: unknown; periods?: unknown; periodMinutes?: unknown };
}

/** The kit the create form starts with: the team's only active kit, otherwise none (S3.1-S3.3). */
export function preselectedKitId(team: TeamDetails): string | null {
  return team.kits.length === 1 ? (team.kits[0]?.id ?? null) : null;
}

const NOT_FOUND = err({ kind: "not-found" as const });

function formatOverride(format: SaveMatchInput["format"]): MatchFormatOverride {
  return {
    ...(format?.playersOnField !== undefined && { playersOnField: format.playersOnField as number }),
    ...(format?.periods !== undefined && { periods: format.periods as number }),
    ...(format?.periodMinutes !== undefined && { periodMinutes: format.periodMinutes as number }),
  };
}

/** A new kit must be an active kit of this team; the kit a match already has stays valid even if archived. */
function checkKit(kitId: string | null, team: TeamDetails, currentKitId: string | null, errors: FieldError[]): void {
  if (kitId === null || kitId === currentKitId) return;
  if (!team.kits.some((kit) => kit.id === kitId)) errors.push({ field: "kitId", code: "unknown-kit", kitId });
}

/** The kickoff instant for the Madrid-local date and optional time; errors are pushed, never thrown. */
function kickoffOf(date: unknown, time: unknown, errors: FieldError[]): number | null {
  const text = trimmedOrNull(time);
  if (text === null) return null;
  const validDate = validateLocalDate(date);
  if (!validDate.ok) {
    const validTime = validateLocalTime(text);
    if (!validTime.ok) errors.push(validTime.error);
    return null;
  }
  const instant = madridToUtc(validDate.value, text);
  if (!instant.ok) {
    errors.push(instant.error);
    return null;
  }
  return instant.value;
}

/**
 * Creates (no `matchId`) or edits a match for any member of the team. The Madrid-local date and time are
 * turned into the stored instant here, the format snapshot is the team format on create and the match's
 * own snapshot on edit, and nothing is written unless every field is valid.
 */
export function saveMatch(deps: MatchDeps, viewer: Viewer | null, input: SaveMatchInput): Promise<TeamResult<Match>> {
  return asTeamMember(deps, viewer, input.teamId, async (team) => {
    const editing = input.matchId !== undefined;
    const matchId = editing ? parseUuid(input.matchId) : deps.newId();
    if (matchId === null) return NOT_FOUND;
    const existing = editing ? await deps.matches.find(team.id, matchId) : null;
    if (editing && (existing === null || existing.archived)) return NOT_FOUND;

    const errors: FieldError[] = [];
    const kitId = trimmedOrNull(input.kitId);
    checkKit(kitId, team, existing?.match.kitId ?? null, errors);
    const kickoffErrors: FieldError[] = [];
    const kickoffAt = kickoffOf(input.date, input.time, kickoffErrors);

    const base: MatchFormat = existing?.match.format ?? team.format;
    const format = resolveMatchFormat(base, formatOverride(input.format));
    if (!format.ok) errors.push(...format.error);

    const match = createMatch({
      id: matchId,
      teamId: team.id,
      opponent: input.opponent as string,
      isHome: input.isHome as boolean,
      kitId,
      date: input.date as string,
      kickoffAt,
      round: input.round as number | null | undefined,
      competition: input.competition as string | null | undefined,
      format: format.ok ? format.value : base,
    });
    if (!match.ok) errors.push(...match.error);
    errors.push(...kickoffErrors);
    if (errors.length > 0 || !match.ok) return invalidFields(...errors);

    if (editing) await deps.matches.update(team.id, match.value);
    else await deps.matches.create(team.id, match.value);
    return ok(match.value);
  });
}
