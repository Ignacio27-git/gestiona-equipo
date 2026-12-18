import { describe, expect, it, vi } from "vitest";

import { fakeSupabase, type RecordedCall, type Reply } from "@/infrastructure/supabase/fake-client";
import { SourceStateDenied, SourceStateNotFound } from "@/application/importer/source-state-errors";
import { createTeamSourceState } from "@/infrastructure/supabase/team-source-state";

const TEAM = "a1a1a1a1-a1a1-4a1a-8a1a-a1a1a1a1a1a1";

const REPLY = {
  players: [
    { id: "p1", name: "Lucía", source_ref: "p:lucia", archived: false },
    { id: "p2", name: "Marta", source_ref: null, archived: true },
  ],
  matches: [
    { id: "m1", opponent: "Rival CF", match_date: "2027-01-10", is_home: true, round: 1, source_ref: "m:1:h:rival cf", archived: false, has_events: true },
    { id: "m2", opponent: "Otro CD", match_date: "2027-01-17", is_home: false, round: null, source_ref: null, archived: false, has_events: false },
  ],
};

function reader(respond: (call: RecordedCall) => Reply) {
  const fake = fakeSupabase(respond);
  return { state: createTeamSourceState(fake.client), calls: fake.calls };
}

describe("team source state reader", () => {
  it("calls the RPC once with the team id and maps rows to camelCase", async () => {
    const { state, calls } = reader(() => ({ data: REPLY, error: null }));

    expect(await state.read(TEAM)).toEqual({
      players: [
        { id: "p1", name: "Lucía", sourceRef: "p:lucia", archived: false },
        { id: "p2", name: "Marta", sourceRef: null, archived: true },
      ],
      matches: [
        { id: "m1", opponent: "Rival CF", date: "2027-01-10", isHome: true, round: 1, sourceRef: "m:1:h:rival cf", archived: false, hasEvents: true },
        { id: "m2", opponent: "Otro CD", date: "2027-01-17", isHome: false, round: null, sourceRef: null, archived: false, hasEvents: false },
      ],
    });
    expect(calls).toHaveLength(1);
    expect(calls[0]?.root).toEqual(["rpc", "team_source_state", { p_team_id: TEAM }]);
  });

  it("reads an empty team", async () => {
    const { state } = reader(() => ({ data: { players: [], matches: [] }, error: null }));

    expect(await state.read(TEAM)).toEqual({ players: [], matches: [] });
  });

  it("maps 42501 to a denied error and P0002 to not found, without echoing database text", async () => {
    const denied = reader(() => ({ data: null, error: { code: "42501", message: "Lucía is secret" } }));
    const missing = reader(() => ({ data: null, error: { code: "P0002", message: "Lucía is secret" } }));

    const deniedError = await denied.state.read(TEAM).catch((error: Error) => error);
    const missingError = await missing.state.read(TEAM).catch((error: Error) => error);

    expect(deniedError).toBeInstanceOf(SourceStateDenied);
    expect(missingError).toBeInstanceOf(SourceStateNotFound);
    expect((deniedError as Error).message).not.toContain("Lucía");
    expect((missingError as Error).message).not.toContain("Lucía");
  });

  it("throws a generic error on any other database error", async () => {
    const { state } = reader(() => ({ data: null, error: { code: "XX000", message: "Lucía is secret" } }));

    const failure = await state.read(TEAM).catch((error: Error) => error);

    expect(failure).toBeInstanceOf(Error);
    expect(failure).not.toBeInstanceOf(SourceStateDenied);
    expect((failure as Error).message).toBe("Could not read the team state");
  });

  it.each([
    ["null", null],
    ["no players key", { matches: [] }],
    ["a non-array", { players: {}, matches: [] }],
    ["a player without a name", { players: [{ id: "p1", source_ref: null, archived: false }], matches: [] }],
    ["a player with a numeric ref", { players: [{ id: "p1", name: "A", source_ref: 3, archived: false }], matches: [] }],
    ["a match without a date", { players: [], matches: [{ id: "m", opponent: "R", is_home: true, round: 1, source_ref: null, archived: false, has_events: false }] }],
    ["a match with a bad flag", { players: [], matches: [{ id: "m", opponent: "R", match_date: "2027-01-01", is_home: "yes", round: 1, source_ref: null, archived: false, has_events: false }] }],
  ])("rejects a malformed reply (%s)", async (_label, data) => {
    const { state } = reader(() => ({ data, error: null }));

    await expect(state.read(TEAM)).rejects.toThrow("Malformed team state");
  });

  it("writes nothing to the console, names included", async () => {
    const spies = (["log", "info", "warn", "error", "debug"] as const).map((method) => vi.spyOn(console, method).mockImplementation(() => undefined));
    const { state } = reader(() => ({ data: REPLY, error: null }));
    await state.read(TEAM);
    const failing = reader(() => ({ data: null, error: { code: "XX000", message: "Lucía" } }));
    await failing.state.read(TEAM).catch(() => undefined);

    for (const spy of spies) expect(spy).not.toHaveBeenCalled();
    vi.restoreAllMocks();
  });
});
