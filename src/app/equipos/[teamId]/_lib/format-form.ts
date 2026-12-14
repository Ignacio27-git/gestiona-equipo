const text = (data: FormData, name: string): string => {
  const value = data.get(name);
  return typeof value === "string" ? value : "";
};

/** A whole number from its digits, else NaN: the domain refuses NaN as `not-integer`, so nothing is guessed. */
function wholeNumber(value: string): number {
  const trimmed = value.trim();
  return /^\d+$/.test(trimmed) ? Number(trimmed) : Number.NaN;
}

/** The rule as typed; the maximum counts only for `limited`, and an unknown kind is passed on to be refused. */
function substitutionLimit(data: FormData): { kind: string; max?: number } {
  const kind = text(data, "limit");
  return kind === "limited" ? { kind, max: wholeNumber(text(data, "limitMax")) } : { kind };
}

/**
 * Reads the format form into what `saveTeamSettings` validates. Nothing is validated here: the shape is
 * built from the raw fields and the domain says which are wrong.
 */
export function parseFormatForm(data: FormData): { name: string; format: unknown } {
  return {
    name: text(data, "name"),
    format: {
      playersOnField: wholeNumber(text(data, "playersOnField")),
      periods: wholeNumber(text(data, "periods")),
      periodMinutes: wholeNumber(text(data, "periodMinutes")),
      substitutions: { reentry: data.get("reentry") !== null, maxSubstitutions: substitutionLimit(data) },
    },
  };
}
