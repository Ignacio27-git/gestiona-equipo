/**
 * Whole seconds per period that add up to the floor of the summed milliseconds. Each period is floored first; the
 * seconds lost to flooring go one by one to the largest sub-second fractions, ties to the earlier period.
 */
export function apportionSeconds(periodMs: readonly number[]): number[] {
  const floors = periodMs.map((ms) => Math.floor(ms / 1000));
  let remainder = Math.floor(periodMs.reduce((sum, ms) => sum + ms, 0) / 1000) - floors.reduce((sum, value) => sum + value, 0);
  const byFraction = periodMs
    .map((ms, index) => ({ index, fraction: ms % 1000 }))
    .sort((a, b) => b.fraction - a.fraction || a.index - b.index);
  for (const { index } of byFraction) {
    if (remainder <= 0) break;
    floors[index] = (floors[index] ?? 0) + 1;
    remainder -= 1;
  }
  return floors;
}
