// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const { createAdminAuthClient, createSessionClient } = vi.hoisted(() => ({
  createAdminAuthClient: vi.fn(),
  createSessionClient: vi.fn(),
}));
vi.mock("next/headers", () => ({ cookies: async () => ({ getAll: () => [], set: vi.fn() }) }));
vi.mock("@/infrastructure/supabase/env", () => ({
  readSupabaseEnv: () => ({ url: "http://127.0.0.1:54321", publishableKey: "pk-test" }),
}));
vi.mock("@/infrastructure/supabase/server-client", () => ({ createSessionClient }));
vi.mock("@/infrastructure/supabase/admin", () => ({ createAdminAuthClient }));

import { createCoachAccount, deactivateCoachAccount, listCoachAccounts, listAllTeams } from "@/composition/admin";

const ADMIN_ID = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";

/** A session client for one request: who is signed in, and whether they are an admin. */
function sessionAs(user: { id: string } | null, isAdmin: boolean) {
  const rows = (data: unknown) => Object.assign(Promise.resolve({ data, error: null }), { eq: async () => ({ data, error: null }) });
  return {
    auth: { getUser: async () => ({ data: { user }, error: user ? null : { status: 401 } }) },
    rpc: async (fn: string) => ({ data: fn === "is_club_admin" ? isAdmin : [], error: null }),
    from: (table: string) => ({
      select: () => rows(table === "teams" ? [] : [{ user_id: ADMIN_ID, display_name: "Admin" }]),
    }),
  };
}

const adminAuth = () => ({
  auth: {
    admin: {
      listUsers: vi.fn(async () => ({ data: { users: [{ id: ADMIN_ID, email: "admin@club.test" }] }, error: null })),
      createUser: vi.fn(),
      getUserById: vi.fn(),
      updateUserById: vi.fn(),
    },
  },
});

describe("composition admin wiring", () => {
  beforeEach(() => {
    createAdminAuthClient.mockReset();
    createSessionClient.mockReset();
  });

  it("never builds the secret-key client for a coach (S-CA-1)", async () => {
    createSessionClient.mockReturnValue(sessionAs({ id: "coach" }, false));

    expect(await createCoachAccount({ email: "a@club.test", displayName: "A", password: "0123456789" })).toEqual({
      ok: false,
      error: { kind: "forbidden" },
    });
    expect(await listCoachAccounts()).toEqual({ ok: false, error: { kind: "forbidden" } });
    expect(await deactivateCoachAccount({ userId: ADMIN_ID })).toEqual({ ok: false, error: { kind: "forbidden" } });
    expect(createAdminAuthClient).not.toHaveBeenCalled();
  });

  it("never builds the secret-key client without a session (S-CA-2)", async () => {
    createSessionClient.mockReturnValue(sessionAs(null, false));

    expect(await listCoachAccounts()).toEqual({ ok: false, error: { kind: "unauthenticated" } });
    expect(createAdminAuthClient).not.toHaveBeenCalled();
  });

  it("builds it once, only when an admin's request reaches the accounts adapter", async () => {
    createSessionClient.mockReturnValue(sessionAs({ id: ADMIN_ID }, true));
    const admin = adminAuth();
    createAdminAuthClient.mockReturnValue(admin);

    const result = await listCoachAccounts();

    expect(result.ok && result.value).toEqual([
      { userId: ADMIN_ID, email: "admin@club.test", displayName: "Admin", active: true, isAdmin: false },
    ]);
    expect(createAdminAuthClient).toHaveBeenCalledTimes(1);
  });

  it("lists teams for an admin without touching the secret key at all", async () => {
    createSessionClient.mockReturnValue(sessionAs({ id: ADMIN_ID }, true));

    expect(await listAllTeams()).toEqual({ ok: true, value: [] });
    expect(createAdminAuthClient).not.toHaveBeenCalled();
  });
});
