import { deepFreeze } from "@/domain/shared/deep-freeze";
import type { Result } from "@/domain/shared/result";
import type { FieldError } from "@/domain/shared/field-error";
import { validateMatchFormat, type MatchFormat, type SubstitutionRules } from "./match-format";

export type MatchFormatOverride = Partial<Omit<MatchFormat, "substitutions">> & {
  readonly substitutions?: Partial<SubstitutionRules>;
};

/** An explicit `undefined` counts as absent, so the base value is kept. */
function pick<T>(override: T | undefined, base: T): T {
  return override === undefined ? base : override;
}

/**
 * Builds the per-match format snapshot: a shallow per-field merge of the
 * override over the team format (the substitution limit is replaced whole),
 * validated and returned as a fresh frozen value. Later team edits never
 * change an already resolved snapshot.
 */
export function resolveMatchFormat(
  teamFormat: MatchFormat,
  override: MatchFormatOverride = {},
): Result<MatchFormat, FieldError[]> {
  const merged: MatchFormat = {
    playersOnField: pick(override.playersOnField, teamFormat.playersOnField),
    periods: pick(override.periods, teamFormat.periods),
    periodMinutes: pick(override.periodMinutes, teamFormat.periodMinutes),
    substitutions: {
      reentry: pick(override.substitutions?.reentry, teamFormat.substitutions?.reentry),
      maxSubstitutions: pick(
        override.substitutions?.maxSubstitutions,
        teamFormat.substitutions?.maxSubstitutions,
      ),
    },
  };
  const validated = validateMatchFormat(merged);
  return validated.ok ? { ok: true, value: deepFreeze(validated.value) } : validated;
}
