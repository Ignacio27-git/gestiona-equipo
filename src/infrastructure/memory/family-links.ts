import type { FamilyLinkStore } from "@/application/family/ports";

export interface InMemoryFamilyLinksOptions {
  /** The instant stamped on creation and rotation (epoch ms); the database uses `now()`. */
  readonly now?: () => number;
  /** Makes every port call throw this error, to prove failures never reach the caller's result. */
  readonly failWith?: Error;
}

export interface InMemoryFamilyLinks extends FamilyLinkStore {
  /** The stored hashes, for tests only: the real port never reads a hash back. */
  hashes(): readonly string[];
  /** Every port invocation so far. */
  calls(): number;
}

interface Row {
  hash: string;
  createdAt: number;
  rotatedAt: number | null;
}

/** In-memory `FamilyLinkStore` for tests and development: one link per team, like the primary key. */
export function createInMemoryFamilyLinks(options: InMemoryFamilyLinksOptions = {}): InMemoryFamilyLinks {
  const rows = new Map<string, Row>();
  const now = options.now ?? (() => 0);
  let calls = 0;

  const touch = () => {
    calls += 1;
    if (options.failWith) throw options.failWith;
  };

  return {
    hashes: () => [...rows.values()].map((row) => row.hash),
    calls: () => calls,
    async status(teamId) {
      touch();
      const row = rows.get(teamId);
      return row === undefined ? null : { createdAt: row.createdAt, rotatedAt: row.rotatedAt };
    },
    async create(teamId, tokenHash) {
      touch();
      if (rows.has(teamId)) return "exists";
      rows.set(teamId, { hash: tokenHash, createdAt: now(), rotatedAt: null });
      return "created";
    },
    async rotate(teamId, tokenHash) {
      touch();
      const row = rows.get(teamId);
      if (row === undefined) return "missing";
      row.hash = tokenHash;
      row.rotatedAt = now();
      return "rotated";
    },
    async remove(teamId) {
      touch();
      rows.delete(teamId);
    },
  };
}
