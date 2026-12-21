/** Visited pages kept besides the pinned ones. */
export const PAGES_LIMIT = 6;

/** Pages pinned for the offline live console (`/directo`, `/alineacion` of the last warmed match). */
export const PINNED_LIMIT = 2;

export interface IndexEntry {
  readonly usedAt: number;
  readonly pinned: boolean;
}

/** Recency index of the page cache, stored next to the snapshots: a cache's own key order is not recency. */
export type PagesIndex = Readonly<Record<string, IndexEntry>>;

/** Keys to evict from an oldest-to-newest list so that at most `limit` remain. */
export function lruTrim(keys: readonly string[], limit: number): string[] {
  return keys.slice(0, Math.max(0, keys.length - Math.max(0, limit)));
}

/** Marks `key` as the most recent entry. A revisit keeps the pin it already had. */
export function touchEntry(index: PagesIndex, key: string, now: number): PagesIndex {
  return { ...index, [key]: { usedAt: now, pinned: index[key]?.pinned ?? false } };
}

/** Pins exactly the given keys (the next warm-up repins) and unpins everything else. */
export function pinOnly(index: PagesIndex, keys: readonly string[]): PagesIndex {
  const pinned = new Set(keys);
  return Object.fromEntries(Object.entries(index).map(([key, entry]) => [key, { usedAt: entry.usedAt, pinned: pinned.has(key) }]));
}

export function removeEntries(index: PagesIndex, keys: readonly string[]): PagesIndex {
  const removed = new Set(keys);
  return Object.fromEntries(Object.entries(index).filter(([key]) => !removed.has(key)));
}

const oldestFirst = (index: PagesIndex, pinned: boolean): string[] =>
  Object.entries(index)
    .filter(([, entry]) => entry.pinned === pinned)
    .sort(([, a], [, b]) => a.usedAt - b.usedAt)
    .map(([key]) => key);

/** Entries to delete so that at most 6 visited and 2 pinned pages remain, least recently used first. */
export function planEviction(index: PagesIndex): string[] {
  return [...lruTrim(oldestFirst(index, false), PAGES_LIMIT), ...lruTrim(oldestFirst(index, true), PINNED_LIMIT)];
}

/** Reads a stored index defensively: anything malformed becomes an empty index rather than breaking the worker. */
export function parsePagesIndex(value: unknown): PagesIndex {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return {};
  const entries: [string, IndexEntry][] = [];
  for (const [key, entry] of Object.entries(value)) {
    if (typeof entry !== "object" || entry === null) return {};
    const { usedAt, pinned } = entry as Record<string, unknown>;
    if (typeof usedAt !== "number" || typeof pinned !== "boolean") return {};
    entries.push([key, { usedAt, pinned }]);
  }
  return Object.fromEntries(entries);
}
