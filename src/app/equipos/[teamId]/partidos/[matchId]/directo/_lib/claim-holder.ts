/** Who holds the match now, as the server last told this device (MRC-2 `held_by_other`). Times are ISO instants. */
export interface Holder {
  readonly epoch: number;
  readonly claimedAt: string | null;
  readonly syncedAt: string | null;
}

/** "HH:mm" of an ISO instant in the coach's own zone (or the given one), or null when it cannot be read. */
export function clockTime(iso: string, timeZone?: string): string | null {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat("es-ES", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone }).format(date);
}

/**
 * What the takeover dialog tells about the old device (MRC-4, A5): the server time of its last accepted push, or the
 * time it claimed the match when it never pushed.
 */
export function lastSyncOf(holder: Holder, timeZone?: string): { readonly kind: "synced" | "claimed"; readonly time: string } | null {
  const synced = holder.syncedAt === null ? null : clockTime(holder.syncedAt, timeZone);
  if (synced !== null) return { kind: "synced", time: synced };
  const claimed = holder.claimedAt === null ? null : clockTime(holder.claimedAt, timeZone);
  return claimed === null ? null : { kind: "claimed", time: claimed };
}
