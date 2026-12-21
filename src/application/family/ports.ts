import type { TeamFailure } from "@/application/team/ports";
import type { TeamGuardDeps } from "@/application/team/guard";
import type { LocalDate } from "@/domain/match";
import type { Result } from "@/domain/shared/result";

/**
 * Issues family link tokens and hashes them. Node crypto lives in the adapter (D-04): the domain only checks
 * the shape of a token.
 */
export interface FamilyTokens {
  /** A fresh token: 32 random bytes as base64url (43 characters). */
  issue(): string;
  /** The SHA-256 digest of a token as 64 lowercase hex characters: the only form that is ever stored. */
  hash(token: string): string;
}

/** What the coach page may know about a link: that it exists and its dates (epoch ms). Never the token. */
export interface FamilyLinkRecord {
  readonly createdAt: number;
  readonly rotatedAt: number | null;
}

/**
 * The family link of one team. The adapter runs under the caller's session, so RLS decides who may read or
 * write; it never reads a stored hash back (the hash is the bearer key of the public calendar).
 */
export interface FamilyLinkStore {
  /** The dates of the team's link; null when it has none. */
  status(teamId: string): Promise<FamilyLinkRecord | null>;
  /** `exists` when the team already has a link (nothing changes and nothing is disclosed). */
  create(teamId: string, tokenHash: string): Promise<"created" | "exists">;
  /** Replaces the hash and stamps `rotatedAt`; `missing` when the team has no link. */
  rotate(teamId: string, tokenHash: string): Promise<"rotated" | "missing">;
  /** Idempotent: deleting a link that does not exist is not an error. */
  remove(teamId: string): Promise<void>;
}

/** One match as families see it: no venue, kit, score or player data. `id` is only an ordering tie-break. */
export interface FamilyMatch {
  readonly id: string;
  readonly date: LocalDate;
  /** Kickoff instant (epoch ms); null while the time is still to be confirmed. */
  readonly kickoffAt: number | null;
  readonly opponent: string;
  readonly isHome: boolean;
  readonly round: number | null;
  readonly competition: string | null;
}

export interface FamilyCalendarData {
  readonly teamName: string;
  /** Non-archived matches of the team, in no guaranteed order. */
  readonly matches: readonly FamilyMatch[];
}

/**
 * The public side: reads a calendar by the hash of a token, with no session. Null for an unknown, rotated,
 * deleted or malformed hash, with nothing to tell those cases apart. A transport failure throws.
 */
export interface FamilyCalendarSource {
  read(tokenHash: string): Promise<FamilyCalendarData | null>;
}

export type FamilyLinkDeps = TeamGuardDeps & {
  readonly links: FamilyLinkStore;
  readonly tokens: FamilyTokens;
};

export interface FamilyCalendarDeps {
  readonly source: FamilyCalendarSource;
  readonly tokens: FamilyTokens;
}

/** Failures of a link action beyond the team ones: the link exists, is missing, or the confirmation is absent. */
export type FamilyLinkFailure =
  | TeamFailure
  | { readonly kind: "exists" }
  | { readonly kind: "missing" }
  | { readonly kind: "unconfirmed" };

export type FamilyLinkResult<T> = Result<T, FamilyLinkFailure>;

/** The coach page state: no link, or an active one with its dates. */
export type FamilyLinkStatus =
  | { readonly active: false }
  | { readonly active: true; readonly createdAt: number; readonly rotatedAt: number | null };

/** The one moment a token exists in plaintext: the response to create or regenerate. */
export interface IssuedFamilyLink {
  readonly token: string;
}
