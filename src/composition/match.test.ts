// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

import { fakeSupabase, type Reply } from "@/infrastructure/supabase/fake-client";

const { createSessionClient } = vi.hoisted(() => ({ createSessionClient: vi.fn() }));
vi.mock("next/headers", () => ({ cookies: async () => ({ getAll: () => [], set: vi.fn() }) }));
vi.mock("@/infrastructure/supabase/env", () => ({
  readSupabaseEnv: () => ({ url: "http://127.0.0.1:54321", publishableKey: "pk-test" }),
}));
vi.mock("@/infrastructure/supabase/server-client", () => ({ createSessionClient }));

import { archiveMatchOf, calendarFor, matchFor, restoreMatchOf, saveMatchAs } from "@/composition/match";
import { FORMAT_PRESETS } from "@/domain/team";

const TEAM = "a1a1a1a1-a1a1-4a1a-8a1a-a1a1a1a1a1a1";
const MATCH = "10000000-0000-4000-8000-000000000001";
const KIT = "c1000000-0000-4000-8000-000000000001";
const teamRow = { id: TEAM, name: "Benjamín", format: FORMAT_PRESETS.F7 };
const matchRow = {
  id: MATCH,
  team_id: TEAM,
  opponent: "Betis",
  is_home: true,
  kit_id: null,
  match_date: "2026-12-20",
  kickoff_at: null,
  round: null,
  competition: null,
  format: FORMAT_PRESETS.F7,
  archived_at: null,
};

/** A session client: who is signed in and how `from` data calls answer (admin check answers false). */
function sessionAs(user: { id: string } | null, respond: (table: unknown, steps: readonly unknown[][]) => Reply) {
  const data = fakeSupabase((call) => respond(call.root[1], call.steps));
  return {
    client: {
      auth: { getUser: async () => ({ data: { user }, error: user ? null : { status: 401 } }) },
      from: (table: string) => (data.client as { from(t: string): unknown }).from(table),
      rpc: async (fn: string) => (fn === "is_club_admin" ? { data: false, error: null } : { data: null, error: null }),
    },
    calls: data.calls,
  };
}

const reply = (table: unknown, steps: readonly unknown[][]): Reply => {
  if (table === "teams") return { data: teamRow, error: null };
  if (table === "kits") return { data: [{ id: KIT, name: "Home", archived_at: null }], error: null };
  const isWrite = steps.some(([name]) => name === "insert" || name === "update");
  if (isWrite) return { data: [{ id: MATCH }], error: null };
  const single = steps.some(([name]) => name === "maybeSingle");
  return { data: single ? matchRow : [matchRow], error: null };
};

describe("composition match wiring", () => {
  beforeEach(() => createSessionClient.mockReset());

  it("refuses without a session before any data call", async () => {
    const session = sessionAs(null, () => ({ data: null, error: null }));
    createSessionClient.mockReturnValue(session.client);

    expect(await calendarFor(TEAM)).toEqual({ ok: false, error: { kind: "unauthenticated" } });
    expect(session.calls).toHaveLength(0);
  });

  it("answers not-found when RLS hides the team", async () => {
    createSessionClient.mockReturnValue(sessionAs({ id: "coach" }, () => ({ data: null, error: null })).client);

    expect(await calendarFor(TEAM)).toEqual({ ok: false, error: { kind: "not-found" } });
  });

  it("reads the calendar through the session client with the system clock", async () => {
    createSessionClient.mockReturnValue(sessionAs({ id: "coach" }, reply).client);

    const result = await calendarFor(TEAM);

    expect(result.ok && result.value.upcoming.length + result.value.played.length + result.value.archived.length).toBeGreaterThan(0);
  });

  it("loads one match", async () => {
    createSessionClient.mockReturnValue(sessionAs({ id: "coach" }, reply).client);

    const result = await matchFor({ teamId: TEAM, matchId: MATCH });

    expect(result.ok && result.value.match.opponent).toBe("Betis");
  });

  it("creates a match with a generated uuid id and the Madrid kickoff as an instant", async () => {
    const session = sessionAs({ id: "coach" }, reply);
    createSessionClient.mockReturnValue(session.client);

    const result = await saveMatchAs({ teamId: TEAM, opponent: "Betis", isHome: true, date: "2026-12-20", time: "16:00" });

    expect(result.ok).toBe(true);
    const insert = session.calls.find((call) => call.steps.some(([name]) => name === "insert"));
    expect(insert?.steps[0]?.[1]).toMatchObject({
      team_id: TEAM,
      opponent: "Betis",
      kickoff_at: "2026-12-20T15:00:00.000Z",
      id: expect.stringMatching(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/),
    });
  });

  it("archives and restores through updates and never deletes", async () => {
    const session = sessionAs({ id: "coach" }, reply);
    createSessionClient.mockReturnValue(session.client);

    expect((await archiveMatchOf({ teamId: TEAM, matchId: MATCH })).ok).toBe(true);
    expect((await restoreMatchOf({ teamId: TEAM, matchId: MATCH })).ok).toBe(true);

    expect(session.calls.some((call) => call.steps.some(([name]) => name === "delete"))).toBe(false);
    expect(session.calls.filter((call) => call.steps.some(([name]) => name === "update")).length).toBeGreaterThanOrEqual(1);
  });
});
