import type { Authenticator, TeamDirectory, ViewerSource } from "@/application/access/ports";
import type { TeamSummary } from "@/application/access/team-summary";
import { err, ok } from "@/domain/shared/result";

export interface InMemoryAccount {
  readonly userId: string;
  readonly email: string;
  readonly password: string;
  readonly deactivated?: boolean;
}

export interface InMemoryAccessSeed {
  readonly accounts?: readonly InMemoryAccount[];
  readonly admins?: readonly string[];
  readonly teams?: readonly TeamSummary[];
  readonly memberships?: readonly { teamId: string; userId: string }[];
}

/**
 * In-memory access adapters for tests and development: one session at a time,
 * deactivated accounts cannot sign in, and the directory returns copies.
 * The counters let tests prove that a use case did (or did not) reach a port.
 */
export function createInMemoryAccess(seed: InMemoryAccessSeed = {}) {
  const accounts = seed.accounts ?? [];
  const admins = new Set(seed.admins ?? []);
  const teams = seed.teams ?? [];
  const memberships = seed.memberships ?? [];
  let session: string | null = null;
  let signIns = 0;
  let directoryReads = 0;

  const authenticator: Authenticator = {
    async signIn(email, password) {
      signIns += 1;
      const account = accounts.find((candidate) => candidate.email === email);
      if (!account || account.password !== password || account.deactivated) return err("invalid-credentials");
      session = account.userId;
      return ok(undefined);
    },
    async signOut() {
      session = null;
    },
  };

  const viewers: ViewerSource = {
    async current() {
      return session === null ? null : { userId: session, isClubAdmin: admins.has(session) };
    },
  };

  const directory: TeamDirectory = {
    async listMine(userId) {
      directoryReads += 1;
      const mine = new Set(memberships.filter((m) => m.userId === userId).map((m) => m.teamId));
      return structuredClone(teams.filter((team) => mine.has(team.id)));
    },
  };

  return {
    authenticator,
    viewers,
    directory,
    sessionUserId: () => session,
    signInCalls: () => signIns,
    directoryCalls: () => directoryReads,
  };
}
