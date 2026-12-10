import { describe, expect, it } from "vitest";

import {
  createCoachAccounts,
  type AccountsDataClient,
  type AdminAuthClient,
  type AdminUser,
} from "@/infrastructure/supabase/coach-accounts";

type Failure = { status?: number; code?: string; message?: string };

const NOW = Date.parse("2026-12-10T12:00:00Z");

interface Fixture {
  users?: AdminUser[];
  profiles?: { user_id: string; display_name: string }[];
  admins?: unknown;
  adminsError?: unknown;
  createUser?: { user: AdminUser | null; error: Failure | null };
  updateError?: Failure | null;
  getError?: Failure | null;
  perPage?: number;
}

function fixture(options: Fixture = {}) {
  const log: { fn: string; args: unknown[] }[] = [];
  const admin: AdminAuthClient = {
    auth: {
      admin: {
        async createUser(attributes) {
          log.push({ fn: "createUser", args: [attributes] });
          const result = options.createUser ?? { user: { id: "new-id", email: attributes.email }, error: null };
          return { data: { user: result.user }, error: result.error };
        },
        async getUserById(id) {
          log.push({ fn: "getUserById", args: [id] });
          const user = (options.users ?? []).find((candidate) => candidate.id === id) ?? null;
          return { data: { user }, error: options.getError ?? null };
        },
        async listUsers(params) {
          log.push({ fn: "listUsers", args: [params] });
          const users = options.users ?? [];
          const start = (params.page - 1) * params.perPage;
          return { data: { users: users.slice(start, start + params.perPage) }, error: null };
        },
        async updateUserById(id, attributes) {
          log.push({ fn: "updateUserById", args: [id, attributes] });
          return { data: { user: null }, error: options.updateError ?? null };
        },
      },
    },
  };
  const data: AccountsDataClient = {
    from() {
      const rows = options.profiles ?? [];
      const result = (filtered: unknown[]) => ({ data: filtered, error: null });
      return {
        select(columns) {
          log.push({ fn: "profiles.select", args: [columns] });
          return Object.assign(Promise.resolve(result(rows)), {
            eq: async (_column: "user_id", value: string) => result(rows.filter((row) => row.user_id === value)),
          });
        },
      };
    },
    async rpc(fn) {
      log.push({ fn: `rpc.${fn}`, args: [] });
      return { data: options.admins ?? [], error: options.adminsError ?? null };
    },
  };
  const accounts = createCoachAccounts({ admin: () => admin, data, now: () => NOW, pageSize: options.perPage });
  return { accounts, log };
}

const ANA: AdminUser = { id: "u-ana", email: "ana@club.test", banned_until: null };
const LUIS: AdminUser = { id: "u-luis", email: "luis@club.test", banned_until: "2126-12-10T12:00:00Z" };
const EXPIRED: AdminUser = { id: "u-old", email: "old@club.test", banned_until: "2026-01-01T00:00:00Z" };
const BOSS: AdminUser = { id: "u-boss", email: "boss@club.test" };
const PROFILES = [
  { user_id: "u-ana", display_name: "Ana García" },
  { user_id: "u-luis", display_name: "Luis" },
];

describe("createCoachAccounts.list", () => {
  it("combines the auth users, their profile names and the admin flag", async () => {
    const { accounts } = fixture({ users: [ANA, LUIS, BOSS], profiles: PROFILES, admins: ["u-boss"] });

    expect(await accounts.list()).toEqual([
      { userId: "u-ana", email: "ana@club.test", displayName: "Ana García", active: true, isAdmin: false },
      { userId: "u-luis", email: "luis@club.test", displayName: "Luis", active: false, isAdmin: false },
      { userId: "u-boss", email: "boss@club.test", displayName: "boss@club.test", active: true, isAdmin: true },
    ]);
  });

  it("treats a ban in the past as active and falls back to the metadata name", async () => {
    const withMeta: AdminUser = { ...EXPIRED, user_metadata: { display_name: "Vieja Baja" } };
    const { accounts } = fixture({ users: [withMeta], profiles: [] });

    expect(await accounts.list()).toEqual([
      { userId: "u-old", email: "old@club.test", displayName: "Vieja Baja", active: true, isAdmin: false },
    ]);
  });

  it("reads every page of users", async () => {
    const users = [ANA, LUIS, BOSS].map((user) => ({ ...user }));
    const { accounts, log } = fixture({ users, profiles: PROFILES, perPage: 2 });

    expect((await accounts.list()).map((account) => account.userId)).toEqual(["u-ana", "u-luis", "u-boss"]);
    expect(log.filter((entry) => entry.fn === "listUsers").map((entry) => entry.args)).toEqual([
      [{ page: 1, perPage: 2 }],
      [{ page: 2, perPage: 2 }],
    ]);
  });

  it("fails closed when it cannot tell who the admins are", async () => {
    const { accounts } = fixture({ users: [ANA], adminsError: { code: "42501" } });

    await expect(accounts.list()).rejects.toThrow("Could not load the admin list");
  });
});

describe("createCoachAccounts.get", () => {
  it("returns the account with its profile name and admin flag", async () => {
    const { accounts, log } = fixture({ users: [ANA, BOSS], profiles: PROFILES, admins: ["u-boss"] });

    expect(await accounts.get("u-ana")).toEqual({
      userId: "u-ana",
      email: "ana@club.test",
      displayName: "Ana García",
      active: true,
      isAdmin: false,
    });
    expect((await accounts.get("u-boss"))?.isAdmin).toBe(true);
    expect(log.some((entry) => entry.fn === "getUserById")).toBe(true);
  });

  it("returns null for an unknown user and throws for any other failure", async () => {
    expect(await fixture({ users: [] }).accounts.get("missing")).toBeNull();
    expect(await fixture({ users: [], getError: { status: 404, code: "user_not_found" } }).accounts.get("missing")).toBeNull();
    await expect(fixture({ users: [ANA], getError: { status: 500 } }).accounts.get("u-ana")).rejects.toThrow(
      "Could not load the account",
    );
  });
});

describe("createCoachAccounts.create", () => {
  it("creates a confirmed user with the display name in its metadata and returns no password", async () => {
    const { accounts, log } = fixture();

    const result = await accounts.create({ email: "luis@club.test", displayName: "Luis", password: "0123456789" });

    expect(log[0]).toEqual({
      fn: "createUser",
      args: [
        {
          email: "luis@club.test",
          password: "0123456789",
          email_confirm: true,
          user_metadata: { display_name: "Luis" },
        },
      ],
    });
    expect(result).toEqual({
      ok: true,
      value: { userId: "new-id", email: "luis@club.test", displayName: "Luis", active: true, isAdmin: false },
    });
    expect(JSON.stringify(result)).not.toContain("0123456789");
  });

  it("maps an existing email to email-taken", async () => {
    const { accounts } = fixture({ createUser: { user: null, error: { status: 422, code: "email_exists" } } });

    expect(await accounts.create({ email: "ana@club.test", displayName: "Ana", password: "0123456789" })).toEqual({
      ok: false,
      error: "email-taken",
    });
  });

  it("throws a generic error for anything else, without the backend message", async () => {
    const { accounts } = fixture({
      createUser: { user: null, error: { status: 500, message: "sb_secret_TOPSECRET exploded" } },
    });

    await expect(accounts.create({ email: "a@club.test", displayName: "A", password: "0123456789" })).rejects.toThrow(
      new Error("Could not create the account"),
    );
  });
});

describe("createCoachAccounts.setPassword / setActive", () => {
  it("sets the password with updateUserById", async () => {
    const { accounts, log } = fixture();

    await accounts.setPassword("u-ana", "another-password");

    expect(log).toEqual([{ fn: "updateUserById", args: ["u-ana", { password: "another-password" }] }]);
  });

  it("bans for 100 years to deactivate and lifts the ban to reactivate", async () => {
    const { accounts, log } = fixture();

    await accounts.setActive("u-ana", false);
    await accounts.setActive("u-ana", true);

    expect(log).toEqual([
      { fn: "updateUserById", args: ["u-ana", { ban_duration: "876000h" }] },
      { fn: "updateUserById", args: ["u-ana", { ban_duration: "none" }] },
    ]);
  });

  it("throws generic errors when the update fails", async () => {
    const { accounts } = fixture({ updateError: { status: 500, message: "sb_secret_TOPSECRET" } });

    await expect(accounts.setPassword("u-ana", "another-password")).rejects.toThrow("Could not update the password");
    await expect(accounts.setActive("u-ana", false)).rejects.toThrow("Could not change the account status");
  });
});
