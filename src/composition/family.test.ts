// @vitest-environment node
import { createHash } from "node:crypto";

import { beforeEach, describe, expect, it, vi } from "vitest";

import { fakeSupabase, type Reply } from "@/infrastructure/supabase/fake-client";

const { createSessionClient, createAnonClient, cookies } = vi.hoisted(() => ({
  createSessionClient: vi.fn(),
  createAnonClient: vi.fn(),
  cookies: vi.fn(async () => ({ getAll: () => [], set: vi.fn() })),
}));
vi.mock("next/headers", () => ({ cookies }));
vi.mock("@/infrastructure/supabase/env", () => ({
  readSupabaseEnv: () => ({ url: "http://127.0.0.1:54321", publishableKey: "pk-test" }),
}));
vi.mock("@/infrastructure/supabase/server-client", () => ({ createSessionClient }));
vi.mock("@/infrastructure/supabase/anon-client", () => ({ createAnonClient }));

import {
  createFamilyLinkAs,
  deactivateFamilyLinkAs,
  familyCalendarFor,
  familyLinkStatusFor,
  regenerateFamilyLinkAs,
} from "@/composition/family";
import { isFamilyToken } from "@/domain/family";
import { FORMAT_PRESETS } from "@/domain/team";

const TEAM = "a1a1a1a1-a1a1-4a1a-8a1a-a1a1a1a1a1a1";
const TOKEN = "AbCdEfGhIjKlMnOpQrStUvWxYz0123456789_-abcde";
const teamRow = { id: TEAM, name: "Benjamín", format: FORMAT_PRESETS.F7 };

function sessionAs(user: { id: string } | null, respond: (table: unknown) => Reply) {
  const data = fakeSupabase((call) => respond(call.root[1]));
  return {
    client: {
      auth: { getUser: async () => ({ data: { user }, error: user ? null : { status: 401 } }) },
      from: (table: string) => (data.client as { from(t: string): unknown }).from(table),
      rpc: async (fn: string, args: unknown) =>
        fn === "is_club_admin" ? { data: false, error: null } : (data.client as { rpc(f: string, a: unknown): unknown }).rpc(fn, args),
    },
    calls: data.calls,
  };
}

describe("composition family link wiring", () => {
  beforeEach(() => {
    createSessionClient.mockReset();
    createAnonClient.mockReset();
    cookies.mockClear();
  });

  it("refuses without a session before any data call", async () => {
    const session = sessionAs(null, () => ({ data: null, error: null }));
    createSessionClient.mockReturnValue(session.client);

    expect(await createFamilyLinkAs(TEAM)).toEqual({ ok: false, error: { kind: "unauthenticated" } });
    expect(session.calls).toHaveLength(0);
  });

  it("creates the link through the session client, storing the hash of the issued token only", async () => {
    const session = sessionAs({ id: "coach" }, (table) =>
      table === "teams" ? { data: teamRow, error: null } : { data: [], error: null },
    );
    createSessionClient.mockReturnValue(session.client);

    const result = await createFamilyLinkAs(TEAM);

    expect(result.ok && isFamilyToken(result.value.token)).toBe(true);
    const insert = session.calls.find((call) => call.root[1] === "team_family_links");
    expect(insert?.steps).toEqual([
      ["insert", { team_id: TEAM, token_hash: createHash("sha256").update(result.ok ? result.value.token : "").digest("hex") }],
    ]);
  });

  it("reports the link state without any token and offers regenerate and deactivate guarded by confirmation", async () => {
    const session = sessionAs({ id: "coach" }, (table) =>
      table === "teams"
        ? { data: teamRow, error: null }
        : table === "team_family_links"
          ? { data: { created_at: "2026-12-20T09:00:00+00:00", rotated_at: null }, error: null }
          : { data: [], error: null },
    );
    createSessionClient.mockReturnValue(session.client);

    expect(await familyLinkStatusFor(TEAM)).toEqual({
      ok: true,
      value: { active: true, createdAt: Date.UTC(2026, 11, 20, 9), rotatedAt: null },
    });
    expect(await regenerateFamilyLinkAs(TEAM, false)).toEqual({ ok: false, error: { kind: "unconfirmed" } });
    expect(await deactivateFamilyLinkAs(TEAM, false)).toEqual({ ok: false, error: { kind: "unconfirmed" } });
  });
});

describe("familyCalendarFor", () => {
  beforeEach(() => {
    createSessionClient.mockReset();
    createAnonClient.mockReset();
    cookies.mockClear();
  });

  it("reads through the anon client with the hash and never touches cookies or the session client", async () => {
    const rpc = vi.fn(async () => ({
      data: { team_name: "Benjamín", matches: [], players: [], archived_scorers: [] },
      error: null,
    }));
    createAnonClient.mockReturnValue({ rpc });

    const view = await familyCalendarFor(TOKEN);

    expect(view).toEqual({ teamName: "Benjamín", upcoming: [], played: [], goals: [] });
    expect(rpc).toHaveBeenCalledWith("family_calendar", {
      p_token_hash: createHash("sha256").update(TOKEN).digest("hex"),
    });
    expect(cookies).not.toHaveBeenCalled();
    expect(createSessionClient).not.toHaveBeenCalled();
  });

  it("answers null for a malformed token without any RPC", async () => {
    const rpc = vi.fn();
    createAnonClient.mockReturnValue({ rpc });

    expect(await familyCalendarFor("abc")).toBeNull();
    expect(rpc).not.toHaveBeenCalled();
  });

  it("answers null when the RPC knows no such link", async () => {
    createAnonClient.mockReturnValue({ rpc: async () => ({ data: null, error: null }) });

    expect(await familyCalendarFor(TOKEN)).toBeNull();
  });
});
