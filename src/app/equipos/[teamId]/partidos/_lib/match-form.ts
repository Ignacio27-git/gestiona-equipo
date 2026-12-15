const text = (data: FormData, name: string): string => {
  const value = data.get(name);
  return typeof value === "string" ? value : "";
};

/** A whole number from its digits, else NaN: the domain refuses NaN as `not-integer`, so nothing is guessed. */
function wholeNumber(value: string): number {
  const trimmed = value.trim();
  return /^\d+$/.test(trimmed) ? Number(trimmed) : Number.NaN;
}

/** A blank field is absent; anything else is read as a whole number. */
function optionalWholeNumber(value: string): number | null {
  return value.trim() === "" ? null : wholeNumber(value);
}

/** Only the two known venues become a boolean; anything else stays undefined for the domain to refuse. */
function isHomeOf(venue: string): boolean | undefined {
  if (venue === "home") return true;
  return venue === "away" ? false : undefined;
}

/**
 * Reads the match form into what `saveMatch` validates. Nothing is validated here: the shape is built from
 * the raw fields and the domain says which are wrong. The team id is read by the action, not here. The players
 * on the field are never read: the team decides them.
 */
export function parseMatchForm(data: FormData) {
  return {
    matchId: text(data, "matchId") || undefined,
    opponent: text(data, "opponent"),
    isHome: isHomeOf(text(data, "venue")),
    date: text(data, "date"),
    time: text(data, "time"),
    kitId: text(data, "kitId").trim() || null,
    round: optionalWholeNumber(text(data, "round")),
    competition: text(data, "competition"),
    format: {
      periods: wholeNumber(text(data, "periods")),
      periodMinutes: wholeNumber(text(data, "periodMinutes")),
    },
  };
}

/**
 * The kit the form starts with: the one a saved match has (even none), else the team's only active kit.
 * "" is the "Sin equipación" choice.
 */
export function initialKitId(kits: readonly { id: string }[], match: { kitId: string | null } | undefined): string {
  if (match !== undefined) return match.kitId ?? "";
  return kits.length === 1 ? (kits[0]?.id ?? "") : "";
}
