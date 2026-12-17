import type { MatchFormat } from "@/domain/team";
import type { Result } from "@/domain/shared/result";

import type { TeamSummary } from "./team-summary";

/** An account as the club admin sees it. The password is never part of it. */
export interface CoachAccount {
  readonly userId: string;
  readonly email: string;
  readonly displayName: string;
  /** False while the account is deactivated (banned): it keeps its data but cannot sign in. */
  readonly active: boolean;
  /** Admin and coach roles are independent (TA-4); admin accounts are protected from the actions below. */
  readonly isAdmin: boolean;
}

/** A coach assigned to a team. */
export interface CoachRef {
  readonly userId: string;
  readonly displayName: string;
}

/** Account operations. The adapter holds the secret key; use cases only ever see this port (CA-2). */
export interface CoachAccounts {
  list(): Promise<CoachAccount[]>;
  get(userId: string): Promise<CoachAccount | null>;
  /** `email-taken` when the (lowercased) email already has an account. Any other failure throws. */
  create(input: { email: string; displayName: string; password: string }): Promise<Result<CoachAccount, "email-taken">>;
  /** Also revokes the account's existing sessions (verified in phase 0). */
  setPassword(userId: string, password: string): Promise<void>;
  setActive(userId: string, active: boolean): Promise<void>;
}

/** The two links of a team's external source, opaque to access. Structurally what the importer validates. */
export interface TeamSourceLinks {
  readonly calendarUrl: string;
  readonly teamUrl: string;
}

/** Every team of the club; the adapter runs under the admin's own session, so RLS applies. */
export interface TeamCatalog {
  listAll(): Promise<TeamSummary[]>;
  find(teamId: string): Promise<TeamSummary | null>;
  /** The team and its first kit are created together, or neither (one RPC). */
  create(input: { name: string; format: MatchFormat; kitName: string }): Promise<TeamSummary>;
  /** The team, its first kit and its source links are created together, or none of them (one RPC). */
  createWithSource(input: {
    name: string;
    format: MatchFormat;
    kitName: string;
    source: TeamSourceLinks;
  }): Promise<TeamSummary>;
}

export interface Memberships {
  listForTeam(teamId: string): Promise<CoachRef[]>;
  /** Idempotent: assigning an existing member succeeds. */
  assign(teamId: string, userId: string): Promise<void>;
  remove(teamId: string, userId: string): Promise<void>;
}

export interface AdminDeps {
  readonly accounts: CoachAccounts;
  readonly teams: TeamCatalog;
  readonly memberships: Memberships;
}
