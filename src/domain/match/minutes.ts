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
