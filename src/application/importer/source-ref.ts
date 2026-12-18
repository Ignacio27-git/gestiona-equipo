/**
 * Derivation of `source_ref` (RR-12): the plain normalized key of an RFAF item, computed from RFAF data
 * only. Pure (D-04): no clock, no I/O. `normalizeKey` mirrors the inline SQL expression of
 * `import_team_from_source` (accents plus n-tilde and c-cedilla folded, whitespace runs collapsed, lower case),
 * so the natural key the plan compares is the one the database compares.
 */

/** The database stores at most 60 characters of a player name or opponent (RI-8). */
const KEY_LENGTH = 60;

const FOLD_FROM = "ÁÀÄÂáàäâÉÈËÊéèëêÍÌÏÎíìïîÓÒÖÔóòöôÚÙÜÛúùüûÑñÇç";
const FOLD_TO = "AAAAaaaaEEEEeeeeIIIIiiiiOOOOooooUUUUuuuuNnCc";
const FOLD = new Map(Array.from(FOLD_FROM).map((char, index) => [char, FOLD_TO[index] ?? char]));

/** Cut to 60 code points first, then fold accents, collapse whitespace (non-breaking space included), trim, lower-case. */
export function normalizeKey(value: string): string {
  const cut = Array.from(value).slice(0, KEY_LENGTH);
  const folded = cut.map((char) => FOLD.get(char) ?? char).join("");
  return folded.replace(/[\s ]+/g, " ").trim().toLowerCase();
}

/** `p:<key(name)>`. Call it with the cleaned name. */
export function playerRef(name: string): string {
  return `p:${normalizeKey(name)}`;
}

/** `m:<round>:<h|a>:<key(opponent)>`, or null without a round (such a match is matched by its natural key only). */
export function matchRef(fixture: { readonly round: number | null; readonly isHome: boolean; readonly opponent: string }): string | null {
  if (fixture.round === null) return null;
  return `m:${fixture.round}:${fixture.isHome ? "h" : "a"}:${normalizeKey(fixture.opponent)}`;
}
