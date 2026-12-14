// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

import { fakeSupabase, type Reply } from "@/infrastructure/supabase/fake-client";

const { createSessionClient } = vi.hoisted(() => ({ createSessionClient: vi.fn() }));
vi.mock("next/headers", () => ({ cookies: async () => ({ getAll: () => [], set: vi.fn() }) }));
vi.mock("@/infrastructure/supabase/env", () => ({
  readSupabaseEnv: () => ({ url: "http://127.0.0.1:54321", publishableKey: "pk-test" }),
}));
vi.mock("@/infrastructure/supabase/server-client", () => ({ createSessionClient }));

import { addKitToTeam, listTeamSquad, saveTeamSettingsAs, teamDetailsFor } from "@/composition/team";
import { FORMAT_PRESETS } from "@/domain/team";

const TEAM = "a1a1a1a1-a1a1-4a1a-8a1a-a1a1a1a1a1a1";
const teamRow = { id: TEAM, name: "Benjamín", format: FORMAT_PRESETS.F7 };

/** A session client: who is signed in, whether they are an admin, and how `from`/`rpc` data calls answer. */
function sessionAs(user: { id: string } | null, isAdmin: boolean, respond: (table: unknown, fn?: unknown) => Reply) {
  const data = fakeSupabase((call) => respond(call.root[1], call.root[0] === "rpc" ? call.root[1] : undefined));
  return {
    client: {
      auth: { getUser: async () => ({ data: { user }, error: user ? null : { status: 401 } }) },
      from: (table: string) => (data.client as { from(t: string): unknown }).from(table),
      rpc: async (fn: string, args: unknown) =>
        fn === "is_club_admin" ? { data: isAdmin, error: null } : (data.client as { rpc(f: string, a: unknown): unknown }).rpc(fn, args),
    },
    calls: data.calls,
  };
}

describe("composition team wiring", () => {
  beforeEach(() => createSessionClient.mockReset());

  it("refuses without a session before any data call", async () => {
    const session = sessionAs(null, false, () => ({ data: null, error: null }));
    createSessionClient.mockReturnValue(session.client);

    expect(await teamDetailsFor(TEAM)).toEqual({ ok: false, error: { kind: "unauthenticated" } });
    expect(session.calls).toHaveLength(0);
  });

  it("loads the team and its kits through the session client for a member", async () => {
    const session = sessionAs({ id: "coach" }, false, (table) =>
      table === "teams" ? { data: teamRow, error: null } : { data: [{ id: "k1", name: "Home", archived_at: null }], error: null },
    );
    createSessionClient.mockReturnValue(session.client);

    const result = await teamDetailsFor(TEAM);

    expect(result.ok && result.value.kits).toEqual([{ id: "k1", name: "Home" }]);
  });

  it("answers not-found when RLS hides the team", async () => {
    createSessionClient.mockReturnValue(sessionAs({ id: "coach" }, false, () => ({ data: null, error: null })).client);

    expect(await listTeamSquad({ teamId: TEAM })).toEqual({ ok: false, error: { kind: "not-found" } });
  });

  it("refuses a coach changing settings, and adds kits with a generated uuid id", async () => {
    const session = sessionAs({ id: "coach" }, false, (table) =>
      table === "teams" ? { data: teamRow, error: null } : { data: [{ id: "k1", name: "Home", archived_at: null }], error: null },
    );
    createSessionClient.mockReturnValue(session.client);

    expect(await saveTeamSettingsAs({ teamId: TEAM, name: "X", format: FORMAT_PRESETS.F7 })).toEqual({
      ok: false,
      error: { kind: "forbidden" },
    });

    expect((await addKitToTeam({ teamId: TEAM, name: "Away" })).ok).toBe(true);
    const insert = session.calls.find((call) => call.steps.some(([name]) => name === "insert"));
    expect(insert?.steps[0]?.[1]).toMatchObject({
      team_id: TEAM,
      name: "Away",
      id: expect.stringMatching(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/),
    });
  });
});
