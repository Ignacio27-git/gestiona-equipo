import { describe, expect, it, vi } from "vitest";

import { COACH, F7_2X25, matchSetup } from "@/infrastructure/memory/match-fixture";

import { preselectedKitId, saveMatch } from "./save-match";

type Setup = Awaited<ReturnType<typeof matchSetup>>;

const issues = (result: Awaited<ReturnType<typeof saveMatch>>) =>
  !result.ok && result.error.kind === "invalid" ? result.error.issues.map((i) => [i.field, i.code]) : null;

const base = (s: Setup) => ({ teamId: s.teamId, opponent: "Atletico", isHome: true, date: "2026-12-20" });

async function create(s: Setup, extra: Record<string, unknown> = {}) {
  const result = await saveMatch(s.deps, COACH, { ...base(s), ...extra });
  if (!result.ok) throw new Error(`create failed: ${JSON.stringify(result.error)}`);
  return result.value;
}

describe("saveMatch (create)", () => {
  it("creates a date-only match with the team format snapshot and no kit (S1.1, S1.2, S9.1)", async () => {
    const s = await matchSetup({ kitName: null });

    const match = await create(s);

    expect(match).toMatchObject({
      teamId: s.teamId,
      opponent: "Atletico",
      isHome: true,
      kitId: null,
      date: "2026-12-20",
      kickoffAt: null,
      round: null,
      competition: null,
      format: F7_2X25,
    });
    expect(match.id).toMatch(/^[0-9a-f-]{36}$/);
    expect((await s.matches.find(s.teamId, match.id))?.archived).toBe(false);
  });

  it("converts the Madrid time to a UTC instant, winter and summer (S4.1)", async () => {
    const s = await matchSetup();
    const winter = await create(s, { date: "2026-12-20", time: "16:00" });
    const summer = await create(s, { date: "2026-07-12", time: "18:00" });
    expect(winter.kickoffAt).toBe(Date.UTC(2026, 11, 20, 15, 0));
    expect(summer.kickoffAt).toBe(Date.UTC(2026, 6, 12, 16, 0));
  });

  it("resolves the ambiguous autumn time to the earlier occurrence (S4.3)", async () => {
    const s = await matchSetup();
    expect((await create(s, { date: "2026-10-25", time: "02:30" })).kickoffAt).toBe(Date.UTC(2026, 9, 25, 0, 30));
  });

  it("rejects the nonexistent spring time with the closed code and persists nothing (S4.2)", async () => {
    const s = await matchSetup();

    const result = await saveMatch(s.deps, COACH, { ...base(s), date: "2026-03-29", time: "02:30" });

    expect(issues(result)).toEqual([["time", "nonexistent-time"]]);
    expect(await s.matches.list(s.teamId, { archived: false })).toEqual([]);
  });

  it("reports every invalid field together and persists nothing (S2.2, S2.5, S2.7)", async () => {
    const s = await matchSetup();

    const result = await saveMatch(s.deps, COACH, {
      teamId: s.teamId,
      opponent: "  ",
      isHome: true,
      date: "2026-02-30",
      time: "24:00",
      round: 0,
    });

    expect(issues(result)).toEqual([
      ["opponent", "required"],
      ["date", "invalid-date"],
      ["round", "out-of-range"],
      ["time", "invalid-time"],
    ]);
    expect(await s.matches.list(s.teamId, { archived: false })).toEqual([]);
  });

  it("accepts an empty time, round and competition as absent and a duplicate match (S2.4, S2.6)", async () => {
    const s = await matchSetup();
    const first = await create(s, { opponent: "Betis", time: "", round: null, competition: "  " });
    const second = await create(s, { opponent: "Betis" });
    expect(first).toMatchObject({ kickoffAt: null, round: null, competition: null });
    expect(second.id).not.toBe(first.id);
    expect(await s.matches.list(s.teamId, { archived: false })).toHaveLength(2);
  });

  it("stores round and competition when given", async () => {
    const s = await matchSetup();
    expect(await create(s, { round: 7, competition: " Liga " })).toMatchObject({ round: 7, competition: "Liga" });
  });

  it("makes no network call (S11.2)", async () => {
    const s = await matchSetup();
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    await create(s);
    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });
});

describe("saveMatch guard", () => {
  it("answers not-found for a non-member, writing nothing (S10.3, S13.3)", async () => {
    const s = await matchSetup({ visibleTeams: [] });
    expect(await saveMatch(s.deps, COACH, base(s))).toEqual({ ok: false, error: { kind: "not-found" } });
    expect(await s.matches.list(s.teamId, { archived: false })).toEqual([]);
  });

  it("answers unauthenticated without a viewer and unavailable when a port throws", async () => {
    const s = await matchSetup();
    expect(await saveMatch(s.deps, null, base(s))).toEqual({ ok: false, error: { kind: "unauthenticated" } });
    const broken = await matchSetup({ failWith: new Error("secret backend text") });
    expect(await saveMatch(broken.deps, COACH, base(broken))).toEqual({ ok: false, error: { kind: "unavailable" } });
  });
});

describe("saveMatch kit rules", () => {
  it("preselects the only active kit and nothing for zero or several kits (S3.1-S3.3)", async () => {
    const one = await matchSetup();
    const none = await matchSetup({ kitName: null });
    const two = await matchSetup();
    await two.squad.addKit(two.teamId, { id: "away", name: "Away" });

    expect(preselectedKitId((await one.team.load(one.teamId))!)).toBe(one.kitId);
    expect(preselectedKitId((await none.team.load(none.teamId))!)).toBeNull();
    expect(preselectedKitId((await two.team.load(two.teamId))!)).toBeNull();
  });

  it("creates with a team kit, with no kit on a team without kits (S3.2)", async () => {
    const s = await matchSetup();
    expect((await create(s, { kitId: s.kitId })).kitId).toBe(s.kitId);
    const none = await matchSetup({ kitName: null });
    expect((await create(none)).kitId).toBeNull();
  });

  it("rejects a kit of another team (S3.5)", async () => {
    const s = await matchSetup();
    const other = await s.seedTeam("Alevín");
    expect(issues(await saveMatch(s.deps, COACH, { ...base(s), kitId: other.kitId }))).toEqual([["kitId", "unknown-kit"]]);
    expect(await s.matches.list(s.teamId, { archived: false })).toEqual([]);
  });

  it("rejects an archived kit on create, but keeps it when editing leaves it unchanged (S3.4, S3.6)", async () => {
    const s = await matchSetup();
    await s.squad.addKit(s.teamId, { id: "away", name: "Away" });
    const match = await create(s, { kitId: s.kitId });
    await s.squad.archiveKit(s.teamId, s.kitId);

    expect(issues(await saveMatch(s.deps, COACH, { ...base(s), kitId: s.kitId }))).toEqual([["kitId", "unknown-kit"]]);

    const kept = await saveMatch(s.deps, COACH, { ...base(s), matchId: match.id, opponent: "Renamed", kitId: s.kitId });
    expect(kept.ok && kept.value.kitId).toBe(s.kitId);

    const changed = await saveMatch(s.deps, COACH, { ...base(s), matchId: match.id, kitId: "away" });
    expect(changed.ok && changed.value.kitId).toBe("away");
  });

  it("clears the kit when editing (S3.6)", async () => {
    const s = await matchSetup();
    const match = await create(s, { kitId: s.kitId });
    const cleared = await saveMatch(s.deps, COACH, { ...base(s), matchId: match.id, kitId: null });
    expect(cleared.ok && cleared.value.kitId).toBeNull();
    expect((await s.matches.find(s.teamId, match.id))?.match.kitId).toBeNull();
  });
});

describe("saveMatch format snapshot", () => {
  it("applies the D-09 overrides on top of the team format and leaves the team alone (S9.2)", async () => {
    const s = await matchSetup();

    const match = await create(s, { format: { periodMinutes: 20 } });

    expect(match.format).toEqual({ ...F7_2X25, periodMinutes: 20 });
    expect((await s.team.load(s.teamId))?.format).toEqual(F7_2X25);
  });

  it("rejects out-of-range and non-integer overrides (S9.5)", async () => {
    const s = await matchSetup();
    expect(issues(await saveMatch(s.deps, COACH, { ...base(s), format: { periods: 9, periodMinutes: 1.5 } }))).toEqual([
      ["periods", "out-of-range"],
      ["periodMinutes", "not-integer"],
    ]);
  });

  it("ignores any attempt to override the substitution rules (S9.5)", async () => {
    const s = await matchSetup();
    const match = await create(s, { format: { periodMinutes: 20, substitutions: { reentry: false } } });
    expect(match.format.substitutions).toEqual(F7_2X25.substitutions);
  });

  it("takes the players on the field from the team on create (MFL-R6.S2)", async () => {
    const s = await matchSetup();
    await s.team.updateSettings(s.teamId, { name: "Benjamín", format: { ...F7_2X25, playersOnField: 8 } });

    const match = await create(s, { format: { periodMinutes: 20 } });

    expect(match.format).toEqual({ ...F7_2X25, playersOnField: 8, periodMinutes: 20 });
  });

  it("keeps the match count on edit even when the team later plays with 11 (MFL-R6.S3)", async () => {
    const s = await matchSetup();
    await s.team.updateSettings(s.teamId, { name: "Benjamín", format: { ...F7_2X25, playersOnField: 8 } });
    const match = await create(s);
    await s.team.updateSettings(s.teamId, { name: "Benjamín", format: { ...F7_2X25, playersOnField: 11 } });

    const edited = await saveMatch(s.deps, COACH, { ...base(s), matchId: match.id, format: { periodMinutes: 20 } });

    expect(edited.ok && edited.value.format.playersOnField).toBe(8);
    expect((await create(s)).format.playersOnField).toBe(11);
  });

  it("silently ignores a crafted players-on-field override and keeps the team's count (MFL-R7.S1, S4)", async () => {
    const s = await matchSetup();

    const crafted = await create(s, { format: { playersOnField: 11, periodMinutes: 20 } });

    expect(crafted.format.playersOnField).toBe(7);
    expect(crafted.format.periodMinutes).toBe(20);
    expect((await s.matches.find(s.teamId, crafted.id))?.match.format.playersOnField).toBe(7);
  });

  it("ignores an override on edit too and an invalid crafted value never fails the save (MFL-R7.S3)", async () => {
    const s = await matchSetup();
    const match = await create(s);

    const same = await saveMatch(s.deps, COACH, { ...base(s), matchId: match.id, format: { playersOnField: 7 } as object });
    const invalid = await saveMatch(s.deps, COACH, { ...base(s), matchId: match.id, format: { playersOnField: 9 } as object });

    expect(same.ok && same.value.format.playersOnField).toBe(7);
    expect(invalid.ok && invalid.value.format.playersOnField).toBe(7);
  });

  it("keeps an existing snapshot when the team format changes later (S9.3)", async () => {
    const s = await matchSetup();
    const match = await create(s);
    await s.team.updateSettings(s.teamId, { name: "Benjamín", format: { ...F7_2X25, playersOnField: 8 } });

    expect((await s.matches.find(s.teamId, match.id))?.match.format.playersOnField).toBe(7);
  });

  it("keeps the current snapshot when an edit leaves the format untouched (S9.6)", async () => {
    const s = await matchSetup();
    const match = await create(s);
    await s.team.updateSettings(s.teamId, { name: "Benjamín", format: { ...F7_2X25, playersOnField: 8 } });

    const edited = await saveMatch(s.deps, COACH, { ...base(s), matchId: match.id, opponent: "Renamed" });

    expect(edited.ok && edited.value.format.playersOnField).toBe(7);
  });

  it("changes only the match snapshot when its duration is edited (S9.4)", async () => {
    const s = await matchSetup();
    const match = await create(s);
    const teamBefore = (await s.team.load(s.teamId))?.format;

    const edited = await saveMatch(s.deps, COACH, { ...base(s), matchId: match.id, format: { periodMinutes: 20 } });

    expect(edited.ok && edited.value.format.periodMinutes).toBe(20);
    expect((await s.team.load(s.teamId))?.format).toEqual(teamBefore);
    expect(teamBefore?.periodMinutes).toBe(25);
  });
});

describe("saveMatch (edit)", () => {
  it("updates every editable field and keeps the id (R7)", async () => {
    const s = await matchSetup();
    const match = await create(s, { kitId: s.kitId, time: "16:00", round: 2 });

    const edited = await saveMatch(s.deps, COACH, {
      teamId: s.teamId,
      matchId: match.id,
      opponent: "Sevilla",
      isHome: false,
      date: "2026-12-27",
      time: "",
      kitId: null,
      round: 3,
      competition: "Copa",
    });

    expect(edited.ok && edited.value).toMatchObject({
      id: match.id,
      opponent: "Sevilla",
      isHome: false,
      date: "2026-12-27",
      kickoffAt: null,
      kitId: null,
      round: 3,
      competition: "Copa",
    });
    expect((await s.matches.find(s.teamId, match.id))?.match.opponent).toBe("Sevilla");
    expect(await s.matches.list(s.teamId, { archived: false })).toHaveLength(1);
  });

  it("adds a time to a date-only match and removes it again", async () => {
    const s = await matchSetup();
    const match = await create(s);
    const timed = await saveMatch(s.deps, COACH, { ...base(s), matchId: match.id, time: "16:00" });
    expect(timed.ok && timed.value.kickoffAt).toBe(Date.UTC(2026, 11, 20, 15, 0));
    const dateOnly = await saveMatch(s.deps, COACH, { ...base(s), matchId: match.id, time: null });
    expect(dateOnly.ok && dateOnly.value.kickoffAt).toBeNull();
  });

  it("leaves the stored match unchanged when the edit is invalid (S7.2)", async () => {
    const s = await matchSetup();
    const match = await create(s);

    const result = await saveMatch(s.deps, COACH, { ...base(s), matchId: match.id, opponent: "" });

    expect(issues(result)).toEqual([["opponent", "required"]]);
    expect((await s.matches.find(s.teamId, match.id))?.match).toEqual(match);
  });

  it("answers not-found for an unknown match and for a match of another team (S7.3)", async () => {
    const s = await matchSetup();
    const other = await s.seedTeam("Alevín");
    const foreign = await saveMatch(s.deps, COACH, { ...base(s), teamId: other.teamId, opponent: "Foreign" });
    if (!foreign.ok) throw new Error("setup failed");

    const unknown = await saveMatch(s.deps, COACH, { ...base(s), matchId: "00000000-0000-4000-8000-0000000000ff" });
    const crossTeam = await saveMatch(s.deps, COACH, { ...base(s), matchId: foreign.value.id, opponent: "Hacked" });
    const malformed = await saveMatch(s.deps, COACH, { ...base(s), matchId: "not-a-uuid" });

    for (const result of [unknown, crossTeam, malformed]) expect(result).toEqual({ ok: false, error: { kind: "not-found" } });
    expect((await s.matches.find(other.teamId, foreign.value.id))?.match.opponent).toBe("Foreign");
  });

  it("rejects editing an archived match until it is restored (S8.4)", async () => {
    const s = await matchSetup();
    const match = await create(s);
    await s.matches.archive(s.teamId, match.id);

    const result = await saveMatch(s.deps, COACH, { ...base(s), matchId: match.id, opponent: "Renamed" });

    expect(result).toEqual({ ok: false, error: { kind: "not-found" } });
    expect((await s.matches.find(s.teamId, match.id))?.match.opponent).toBe("Atletico");
  });
});
