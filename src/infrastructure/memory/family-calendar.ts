import type { FamilyCalendarData, FamilyCalendarSource } from "@/application/family/ports";

export interface InMemoryFamilyCalendar extends FamilyCalendarSource {
  /** Makes a hash resolve to this calendar. */
  register(tokenHash: string, data: FamilyCalendarData): void;
  /** Makes every later read throw, to prove an outage is never disguised as an unknown link. */
  failWith(error: Error): void;
  /** Every hash that reached the source, in order. */
  reads(): readonly string[];
}

/** In-memory `FamilyCalendarSource` for tests and development: unknown hashes answer null, like the RPC. */
export function createInMemoryFamilyCalendar(): InMemoryFamilyCalendar {
  const calendars = new Map<string, FamilyCalendarData>();
  const seen: string[] = [];
  let failure: Error | undefined;

  return {
    register(tokenHash, data) {
      calendars.set(tokenHash, structuredClone(data));
    },
    failWith(error) {
      failure = error;
    },
    reads: () => [...seen],
    async read(tokenHash) {
      seen.push(tokenHash);
      if (failure) throw failure;
      const data = calendars.get(tokenHash);
      return data === undefined ? null : structuredClone(data);
    },
  };
}
