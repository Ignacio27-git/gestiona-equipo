import { err, ok, type Result } from "@/domain/shared/result";
import type { FieldError } from "./errors";
import { validateMatchFormat, type MatchFormat } from "./match-format";

export type TeamId = string;

export const TEAM_NAME_MAX_LENGTH = 60;

export interface Team {
  readonly id: TeamId;
  readonly name: string;
  readonly format: MatchFormat;
}

function trimmedOrNull(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed === "" ? null : trimmed;
}

function validateId(id: unknown, errors: FieldError[]): TeamId | undefined {
  const trimmed = trimmedOrNull(id);
  if (trimmed === null) {
    errors.push({ field: "id", code: "required" });
    return undefined;
  }
  return trimmed;
}

function validateName(name: unknown, errors: FieldError[]): string | undefined {
  const trimmed = trimmedOrNull(name);
  if (trimmed === null) {
    errors.push({ field: "name", code: "required" });
    return undefined;
  }
  if (trimmed.length > TEAM_NAME_MAX_LENGTH) {
    errors.push({ field: "name", code: "out-of-range", min: 1, max: TEAM_NAME_MAX_LENGTH });
    return undefined;
  }
  return trimmed;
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
}): Result<Team, FieldError[]> {
  const errors: FieldError[] = [];
  const id = validateId(input.id, errors);
  const name = validateName(input.name, errors);
  const format = validateFormat(input.format, errors);
  if (errors.length > 0) return err(errors);
  return ok({ id: id as TeamId, name: name as string, format: format as MatchFormat });
}

export function renameTeam(team: Team, name: string): Result<Team, FieldError[]> {
  const errors: FieldError[] = [];
  const validName = validateName(name, errors);
  if (errors.length > 0) return err(errors);
  return ok({ ...team, name: validName as string });
}

export function changeTeamFormat(team: Team, format: MatchFormat): Result<Team, FieldError[]> {
  const errors: FieldError[] = [];
  const validFormat = validateFormat(format, errors);
  if (errors.length > 0) return err(errors);
  return ok({ ...team, format: validFormat as MatchFormat });
}
