import type {
  AdminDeps,
  CoachAccount,
  CoachAccounts,
  Memberships,
  TeamCatalog,
  TeamSourceLinks,
} from "@/application/access/admin-ports";
import type { TeamSummary } from "@/application/access/team-summary";
import { err, ok } from "@/domain/shared/result";

export interface InMemoryAdminSeed {
  readonly accounts?: readonly CoachAccount[];
  readonly teams?: readonly TeamSummary[];
  readonly memberships?: readonly { teamId: string; userId: string }[];
  /** Makes every port call throw this error, to prove failures never reach the caller's result. */
  readonly failWith?: Error;
}

/**
 * In-memory admin adapters for tests and development. `calls()` counts every
 * port invocation so a test can prove that a refused action reached no port.
 */
export function createInMemoryAdmin(seed: InMemoryAdminSeed = {}) {
  const accountRows = new Map((seed.accounts ?? []).map((account) => [account.userId, { ...account }]));
  const teamRows = new Map((seed.teams ?? []).map((team) => [team.id, structuredClone(team)]));
  const firstKits = new Map<string, string>();
  const sources = new Map<string, TeamSourceLinks>();
  const members = new Set((seed.memberships ?? []).map((m) => `${m.teamId}|${m.userId}`));
  const passwords = new Map<string, string>();
  let calls = 0;
  let nextId = 1;

  const touch = () => {
    calls += 1;
    if (seed.failWith) throw seed.failWith;
  };
  const generatedId = () => `00000000-0000-4000-8000-${String(nextId++).padStart(12, "0")}`;
  const membersOf = (teamId: string) =>
    [...members].filter((key) => key.startsWith(`${teamId}|`)).map((key) => key.slice(teamId.length + 1));

  const accounts: CoachAccounts = {
    async list() {
      touch();
      return [...accountRows.values()].map((account) => ({ ...account }));
    },
    async get(userId) {
      touch();
      const account = accountRows.get(userId);
      return account ? { ...account } : null;
    },
    async create(input) {
      touch();
      const email = input.email.toLowerCase();
      if ([...accountRows.values()].some((account) => account.email.toLowerCase() === email)) return err("email-taken");
      const account: CoachAccount = { userId: generatedId(), email, displayName: input.displayName, active: true, isAdmin: false };
      accountRows.set(account.userId, account);
      passwords.set(account.userId, input.password);
      return ok({ ...account });
    },
    async setPassword(userId, password) {
      touch();
      passwords.set(userId, password);
    },
    async setActive(userId, active) {
      touch();
      const account = accountRows.get(userId);
      if (account) accountRows.set(userId, { ...account, active });
    },
  };

  const teams: TeamCatalog = {
    async listAll() {
      touch();
      return structuredClone([...teamRows.values()]);
    },
    async find(teamId) {
      touch();
      const team = teamRows.get(teamId);
      return team ? structuredClone(team) : null;
    },
    async create(input) {
      touch();
      const team: TeamSummary = { id: generatedId(), name: input.name, format: structuredClone(input.format) };
      teamRows.set(team.id, team);
      firstKits.set(team.id, input.kitName);
      return structuredClone(team);
    },
    async createWithSource(input) {
      touch();
      const team: TeamSummary = { id: generatedId(), name: input.name, format: structuredClone(input.format) };
      teamRows.set(team.id, team);
      firstKits.set(team.id, input.kitName);
      sources.set(team.id, { ...input.source });
      return structuredClone(team);
    },
  };

  const memberships: Memberships = {
    async listForTeam(teamId) {
      touch();
      return membersOf(teamId).map((userId) => ({ userId, displayName: accountRows.get(userId)?.displayName ?? userId }));
    },
    async assign(teamId, userId) {
      touch();
      members.add(`${teamId}|${userId}`);
    },
    async remove(teamId, userId) {
      touch();
      members.delete(`${teamId}|${userId}`);
    },
  };

  const deps: AdminDeps = { accounts, teams, memberships };
  return {
    accounts,
    teams,
    memberships,
    deps,
    calls: () => calls,
    /** Last password set for the account, or `undefined` when none was set. */
    passwordOf: (userId: string) => passwords.get(userId),
    membersOf,
    /** Name of the first kit a team was created with, or `undefined` for a seeded team. */
    kitNameOf: (teamId: string) => firstKits.get(teamId),
    /** Source links a team was created with, or `undefined` for a manual or seeded team. */
    sourceOf: (teamId: string) => sources.get(teamId),
  };
}
