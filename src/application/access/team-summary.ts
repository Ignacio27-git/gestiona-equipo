import type { FieldError } from "@/domain/shared/field-error";
import { err, ok, type Result } from "@/domain/shared/result";
import { validateId, validateName } from "@/domain/shared/text-fields";
import { validateMatchFormat, type MatchFormat } from "@/domain/team";

/**
 * What the access screens need from a team. It is deliberately not the domain
 * `Team` (no kits yet): the full aggregate arrives with step 1.6.
 */
export interface TeamSummary {
  readonly id: string;
  readonly name: string;
  readonly format: MatchFormat;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

/** Validates a stored row so adapters never hand malformed data to the UI. */
export function toTeamSummary(row: unknown): Result<TeamSummary, FieldError[]> {
  const source = isRecord(row) ? row : {};
  const errors: FieldError[] = [];

  const id = validateId("id", source.id, errors);
  const name = validateName("name", source.name, errors);
  const format = validateMatchFormat(isRecord(source.format) ? (source.format as unknown as MatchFormat) : ({} as MatchFormat));
  if (!format.ok) errors.push(...format.error);

  if (errors.length > 0 || id === undefined || name === undefined || !format.ok) return err(errors);
  return ok({ id, name, format: format.value });
}
