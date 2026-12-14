/** Whole minutes played: 59 s is 0 min, 60 s is 1 min. */
export function floorMinutes(seconds: number): number {
  return Math.floor(seconds / 60);
}

/**
 * Players sorted by least time played first. `players` must already be in
 * called-up order: the sort is stable, so ties keep that order.
 */
export function orderByLeastPlayed<T extends { readonly seconds: number }>(players: readonly T[]): T[] {
  return [...players].sort((a, b) => a.seconds - b.seconds);
}

/**
 * Equal share of the field time among everybody called up:
 * `floor(elapsed * playersOnField / calledUp)`. With nobody called up there is
 * nothing to share, so the result is 0 rather than a division by zero.
 */
export function fairShareSeconds(elapsedSeconds: number, playersOnField: number, calledUp: number): number {
  if (calledUp <= 0) return 0;
  return Math.floor((elapsedSeconds * playersOnField) / calledUp);
}

/**
 * Provisional thresholds of the "owed" marker (D.1/D-33), the same numbers as the design prototype
 * (`docs/design/reference.html`): a player is owed once the deficit reaches `max(floorMinutes, round(ratio * fair))`.
 * Kept in one place so the design decision can change them without touching the logic.
 */
export const OWED_RULE = { floorMinutes: 2, ratio: 0.4 } as const;

/**
 * Whether a player is owed minutes, on the whole-minutes basis the screen shows: `played = floorMinutes(played)`,
 * `fair = round(fair / 60)`, owed iff `fair - played >= max(floor, round(fair * ratio))`.
 */
export function isOwed(playedSeconds: number, fairShareSeconds: number): boolean {
  const played = floorMinutes(playedSeconds);
  const fair = Math.round(fairShareSeconds / 60);
  return fair - played >= Math.max(OWED_RULE.floorMinutes, Math.round(fair * OWED_RULE.ratio));
}
