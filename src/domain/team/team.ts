import { err, ok, type Result } from "@/domain/shared/result";
import type { FieldError } from "@/domain/shared/field-error";
import { NAME_MAX_LENGTH, validateId, validateName } from "@/domain/shared/text-fields";
import { validateKits, type Kit } from "./kit";
import { validateMatchFormat, type MatchFormat } from "./match-format";

export type TeamId = string;

export const TEAM_NAME_MAX_LENGTH = NAME_MAX_LENGTH;

export interface Team {
  readonly id: TeamId;
  readonly name: string;
  readonly format: MatchFormat;
  readonly kits: readonly Kit[];
}

/** A missing format is an error: there is no default, the club admin chooses it. */
function validateFormat(format: unknown, errors: FieldError[]): MatchFormat | undefined {
  if (typeof format !== "object" || format === null) {
    errors.push({ field: "format", code: "required" });
    return undefined;
  }
  const result = validateMatchFormat(format as MatchFormat);
  if (!result.ok) {
    errors.push(...result.error);
    return undefined;
  }
  return result.value;
}

export function createTeam(input: {
  id: TeamId;
  name: string;
  format: MatchFormat;
  kits: readonly Kit[];
}): Result<Team, FieldError[]> {
  const errors: FieldError[] = [];
  const id = validateId("id", input.id, errors);
  const name = validateName("name", input.name, errors);
  const format = validateFormat(input.format, errors);
  const kits = validateKits(input.kits);
  if (!kits.ok) errors.push(...kits.error);
  if (!kits.ok || errors.length > 0) return err(errors);
  return ok({
    id: id as TeamId,
    name: name as string,
    format: format as MatchFormat,
    kits: kits.value,
  });
}

export function renameTeam(team: Team, name: string): Result<Team, FieldError[]> {
  const errors: FieldError[] = [];
  const validName = validateName("name", name, errors);
  if (errors.length > 0) return err(errors);
  return ok({ ...team, name: validName as string });
}

export function changeTeamFormat(team: Team, format: MatchFormat): Result<Team, FieldError[]> {
  const errors: FieldError[] = [];
  const validFormat = validateFormat(format, errors);
  if (errors.length > 0) return err(errors);
  return ok({ ...team, format: validFormat as MatchFormat });
}
