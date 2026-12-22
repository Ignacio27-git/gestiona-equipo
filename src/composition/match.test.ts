// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

import { fakeSupabase, type Reply } from "@/infrastructure/supabase/fake-client";

const { createSessionClient } = vi.hoisted(() => ({ createSessionClient: vi.fn() }));
vi.mock("next/headers", () => ({ cookies: async () => ({ getAll: () => [], set: vi.fn() }) }));
vi.mock("@/infrastructure/supabase/env", () => ({
  readSupabaseEnv: () => ({ url: "http://127.0.0.1:54321", publishableKey: "pk-test" }),
}));
vi.mock("@/infrastructure/supabase/server-client", () => ({ createSessionClient }));

import {
  addGuestAs,
  archiveMatchOf,
  calendarFor,
  claimRecordingAs,
  liveMatchFor,
  matchFor,
  matchReportFor,
  pushEventsAs,
  recordLiveEventAs,
  releaseRecordingAs,
  restoreMatchOf,
  saveMatchAs,
  takeOverRecordingAs,
  teamSeasonStatsFor,
} from "@/composition/match";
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
      rpc: async (...call: [fn: string, args?: unknown]): Promise<{ data: unknown; error: null }> =>
        call[0] === "is_club_admin" ? { data: false, error: null } : { data: null, error: null },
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

  describe("live match wiring", () => {
    const liveReply = (table: unknown, steps: readonly unknown[][]): Reply =>
      table === "match_events" || table === "match_guests" || table === "players" ? { data: [], error: null } : reply(table, steps);

    it("refuses the live actions without a session before any data call", async () => {
      const session = sessionAs(null, () => ({ data: null, error: null }));
      createSessionClient.mockReturnValue(session.client);

      const event = { id: "e1", at: 1, type: "period-started" };
      expect(await liveMatchFor({ teamId: TEAM, matchId: MATCH })).toEqual({ ok: false, error: { kind: "unauthenticated" } });
      expect(await recordLiveEventAs({ teamId: TEAM, matchId: MATCH, event })).toEqual({ ok: false, error: { kind: "unauthenticated" } });
      expect(await addGuestAs({ teamId: TEAM, matchId: MATCH, name: "Pablo" })).toEqual({ ok: false, error: { kind: "unauthenticated" } });
      expect(session.calls).toHaveLength(0);
    });

    it("loads the live match with its frozen format, log, squad and guests", async () => {
      const session = sessionAs({ id: "coach" }, liveReply);
      createSessionClient.mockReturnValue(session.client);

      const result = await liveMatchFor({ teamId: TEAM, matchId: MATCH });

      expect(result).toMatchObject({ ok: true, value: { match: { id: MATCH, format: FORMAT_PRESETS.F7 }, log: [], players: [], guests: [], renderedAt: expect.any(Number) } });
      const tables = session.calls.map((call) => call.root[1]);
      expect(tables).toEqual(expect.arrayContaining(["match_events", "match_guests", "players"]));
    });

    it("refuses the match report without a session and reads the log, squad and guests with one", async () => {
      createSessionClient.mockReturnValue(sessionAs(null, () => ({ data: null, error: null })).client);
      expect(await matchReportFor({ teamId: TEAM, matchId: MATCH })).toEqual({ ok: false, error: { kind: "unauthenticated" } });

      const session = sessionAs({ id: "coach" }, liveReply);
      createSessionClient.mockReturnValue(session.client);
      expect(await matchReportFor({ teamId: TEAM, matchId: MATCH })).toEqual({ ok: true, value: { kind: "not-ended" } });
      const tables = session.calls.map((call) => call.root[1]);
      expect(tables).toEqual(expect.arrayContaining(["match_events", "match_guests", "players"]));
    });

    it("refuses the season stats without a session before any data call", async () => {
      const session = sessionAs(null, () => ({ data: null, error: null }));
      createSessionClient.mockReturnValue(session.client);

      expect(await teamSeasonStatsFor({ teamId: TEAM })).toEqual({ ok: false, error: { kind: "unauthenticated" } });
      expect(session.calls).toHaveLength(0);
    });

    it("reads the season stats through the caller's session client only, never a secret key", async () => {
      const session = sessionAs({ id: "coach" }, liveReply);
      createSessionClient.mockReturnValue(session.client);

      const result = await teamSeasonStatsFor({ teamId: TEAM, sort: { column: "goals", direction: "desc" } });

      expect(result).toEqual({
        ok: true,
        value: {
          team: { id: TEAM, name: "Benjamín" },
          rows: [],
          sort: { column: "goals", direction: "desc" },
          countedMatches: 0,
          skippedMatches: 0,
        },
      });
      const tables = session.calls.map((call) => call.root[1]);
      expect(tables).toEqual(expect.arrayContaining(["matches", "match_events", "match_guests", "players"]));
      expect(createSessionClient).toHaveBeenCalledTimes(1);
      expect(Object.keys(createSessionClient.mock.calls[0]?.[0] as object).sort()).toEqual(["publishableKey", "url"]);
    });

    it("records an event through the append RPC, never a table write", async () => {
      const rpcs: string[] = [];
      const session = sessionAs({ id: "coach" }, liveReply);
      const rpc = session.client.rpc;
      session.client.rpc = async (fn: string, args?: unknown) => {
        rpcs.push(fn);
        return fn === "append_match_event" ? { data: { sequence: 1, event: (args as { p_event: unknown }).p_event }, error: null } : rpc(fn, args);
      };
      createSessionClient.mockReturnValue(session.client);

      const result = await recordLiveEventAs({ teamId: TEAM, matchId: MATCH, event: { id: "e1", at: 1, type: "period-started" } });

      expect(result.ok).toBe(true);
      expect(rpcs).toContain("append_match_event");
      expect(session.calls.some((call) => call.root[1] === "match_events" && call.steps.some(([name]) => name === "insert"))).toBe(false);
    });

    const DEVICE = "d0000000-0000-4000-8000-00000000000d";
    const start = { id: "e1", at: 1, type: "period-started" };

    /** A session whose RPCs are recorded; `answers` decides what each function returns. */
    function recordingSession(answers: Record<string, (args: Record<string, unknown>) => unknown>) {
      const rpcs: { fn: string; args: Record<string, unknown> }[] = [];
      const stored: unknown[] = [];
      const session = sessionAs({ id: "coach" }, (table, steps) =>
        table === "match_events" ? { data: stored, error: null } : liveReply(table, steps),
      );
      const rpc = session.client.rpc;
      session.client.rpc = async (fn: string, args?: unknown) => {
        rpcs.push({ fn, args: (args ?? {}) as Record<string, unknown> });
        const answer = answers[fn];
        if (fn === "append_match_event") stored.push({ sequence: stored.length + 1, event: (args as { p_event: unknown }).p_event });
        return answer === undefined ? rpc(fn, args) : { data: answer((args ?? {}) as Record<string, unknown>), error: null };
      };
      createSessionClient.mockReturnValue(session.client);
      return { rpcs, session };
    }

    it("builds the event store with the claim token when the caller sends one (MRC-5)", async () => {
      const { rpcs } = recordingSession({ append_match_event: (args) => ({ sequence: 1, event: args.p_event }) });

      const result = await recordLiveEventAs({ teamId: TEAM, matchId: MATCH, event: start, fence: { deviceId: DEVICE, epoch: 2 } });

      expect(result.ok).toBe(true);
      expect(rpcs.find((call) => call.fn === "append_match_event")?.args).toEqual({ p_match_id: MATCH, p_event: start, p_device_id: DEVICE, p_epoch: 2 });
    });

    it("sends no claim token when the caller has none (an unclaimed match)", async () => {
      const { rpcs } = recordingSession({ append_match_event: (args) => ({ sequence: 1, event: args.p_event }) });

      await recordLiveEventAs({ teamId: TEAM, matchId: MATCH, event: start });

      expect(rpcs.find((call) => call.fn === "append_match_event")?.args).toEqual({ p_match_id: MATCH, p_event: start });
    });

    it("pushes a batch through the fenced store and answers one outcome per event", async () => {
      const { rpcs } = recordingSession({ append_match_event: (args) => ({ sequence: 1, event: args.p_event }) });

      const result = await pushEventsAs({ teamId: TEAM, matchId: MATCH, events: [start], fence: { deviceId: DEVICE, epoch: 2 } });

      expect(result.results).toEqual([{ eventId: "e1", status: "stored", sequence: 1 }]);
      expect(rpcs.find((call) => call.fn === "append_match_event")?.args).toMatchObject({ p_device_id: DEVICE, p_epoch: 2 });
    });

    it("claims, takes over and releases through the claim functions", async () => {
      const { rpcs } = recordingSession({
        claim_match_recording: () => ({ status: "granted", epoch: 1 }),
        take_over_match_recording: () => ({ status: "granted", epoch: 2 }),
        release_match_recording: () => ({ status: "released", epoch: 2 }),
      });

      expect(await claimRecordingAs({ teamId: TEAM, matchId: MATCH, deviceId: DEVICE })).toEqual({ ok: true, value: { status: "granted", epoch: 1 } });
      expect(await takeOverRecordingAs({ teamId: TEAM, matchId: MATCH, deviceId: DEVICE, expectedEpoch: 1 })).toEqual({ ok: true, value: { epoch: 2 } });
      expect(await releaseRecordingAs({ teamId: TEAM, matchId: MATCH, deviceId: DEVICE, epoch: 2 })).toEqual({ ok: false, error: { kind: "match-not-over" } });
      expect(rpcs.map((call) => call.fn)).toEqual(expect.arrayContaining(["claim_match_recording", "take_over_match_recording"]));
      expect(rpcs.some((call) => call.fn === "release_match_recording")).toBe(false);
    });

    it("refuses the claim actions without a session before any data call", async () => {
      const session = sessionAs(null, () => ({ data: null, error: null }));
      createSessionClient.mockReturnValue(session.client);

      expect(await claimRecordingAs({ teamId: TEAM, matchId: MATCH, deviceId: DEVICE })).toEqual({ ok: false, error: { kind: "unauthenticated" } });
      expect(await pushEventsAs({ teamId: TEAM, matchId: MATCH, events: [start] })).toMatchObject({ results: [{ status: "transient", reason: "session-expired" }] });
      expect(session.calls).toHaveLength(0);
    });

    it("adds a guest with a generated uuid, as an insert on match_guests only", async () => {
      const session = sessionAs({ id: "coach" }, liveReply);
      createSessionClient.mockReturnValue(session.client);

      const result = await addGuestAs({ teamId: TEAM, matchId: MATCH, name: "Pablo", shirtNumber: 12 });

      expect(result).toMatchObject({ ok: true, value: { name: "Pablo", matchId: MATCH, shirtNumber: 12 } });
      const insert = session.calls.find((call) => call.root[1] === "match_guests" && call.steps.some(([name]) => name === "insert"));
      expect(insert?.steps[0]?.[1]).toMatchObject({ team_id: TEAM, match_id: MATCH, name: "Pablo" });
    });
  });
});
