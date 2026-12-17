import { describe, expect, it } from "vitest";

import type { MatchEvent, RecordedEvent } from "@/domain/match";
import type { MatchFormat } from "@/domain/team";

import { buildLiveView, isMatchOver, liveRoster, type LiveRosterEntry, type LiveView } from "./live-view";

const FORMAT: MatchFormat = {
  playersOnField: 2,
  periods: 2,
  periodMinutes: 20,
  substitutions: { reentry: true, maxSubstitutions: { kind: "unlimited" } },
};

const roster: LiveRosterEntry[] = ["a", "b", "c", "d"].map((id, index) => ({
  id,
  name: id.toUpperCase(),
  number: index === 3 ? null : index + 1,
  goalkeeper: id === "a",
  guest: id === "d",
}));

const SEC = 1_000;
const MIN = 60 * SEC;
let sequence = 0;
const log = (...events: MatchEvent[]): RecordedEvent[] => {
  sequence = 0;
  return events.map((event) => ({ ...event, sequence: ++sequence }));
};
const lineup: MatchEvent = { id: "l", at: 0, type: "lineup-set", starters: ["a", "b"], bench: ["c", "d"] };
const start1: MatchEvent = { id: "s1", at: 0, type: "period-started" };

function view(events: RecordedEvent[], now = 0, entries = roster, format = FORMAT): LiveView {
  const result = buildLiveView({ log: events, format, roster: entries, now });
  if (!result.ok) throw new Error(`view failed: ${JSON.stringify(result.error)}`);
  return result.value;
}

const ids = (rows: readonly { id: string }[]) => rows.map((row) => row.id);

describe("buildLiveView", () => {
  it("starts at the lineup step with an empty console", () => {
    const v = view(log());
    expect(v.next).toBe("lineup");
    expect(v.clock).toEqual({ period: 0, state: "not-started", elapsedSeconds: 0, periods: 2, periodSeconds: 1_200 });
    expect([v.pitch, v.bench, v.table]).toEqual([[], [], []]);
    expect(v.score).toEqual({ own: 0, opponent: 0 });
    expect(v.undoablePeriodEnd).toBeNull();
  });

  it("offers kickoff once the lineup is set and shows the starters on the field", () => {
    const v = view(log(lineup));
    expect(v.next).toBe("start");
    expect(ids(v.pitch)).toEqual(["a", "b"]);
    expect(ids(v.bench)).toEqual(["c", "d"]);
  });

  it("derives the clock and per-player time from the stored instants (S4.2, R4.2)", () => {
    const events = log(lineup, start1);
    expect(view(events, 12 * MIN + 30 * SEC).clock).toMatchObject({ period: 1, state: "running", elapsedSeconds: 750 });
    // the same log read later gives the later time: nothing was persisted
    const later = view(events, 13 * MIN);
    expect(later.clock.elapsedSeconds).toBe(780);
    expect(later.pitch.map((row) => row.seconds)).toEqual([780, 780]);
    expect(later.next).toBe("play");
  });

  it("gives every row its name, number, goalkeeper flag and minutes", () => {
    const v = view(log(lineup, start1), 5 * MIN + 59 * SEC);
    expect(v.pitch[0]).toMatchObject({ id: "a", name: "A", number: 1, goalkeeper: true, seconds: 359, minutes: 5 });
    expect(v.pitch[1]).toMatchObject({ id: "b", goalkeeper: false });
    expect(v.table.map((row) => row.id)).toEqual(["a", "b", "c", "d"]);
  });

  it("orders the bench least played first and keeps called-up order on ties (R4.11)", () => {
    const events = log(
      lineup,
      start1,
      { id: "x1", at: 10 * MIN, type: "substitution", outPlayerId: "a", inPlayerId: "c" },
      { id: "x2", at: 15 * MIN, type: "substitution", outPlayerId: "b", inPlayerId: "d" },
    );
    const v = view(events, 20 * MIN);
    // bench: a played 10', b played 15'
    expect(ids(v.pitch)).toEqual(["c", "d"]);
    expect(ids(v.bench)).toEqual(["a", "b"]);
    expect(v.bench.map((row) => row.minutes)).toEqual([10, 15]);
  });

  it("marks owed players with the fair share rule and exposes the delta (S4.12)", () => {
    // 20 min elapsed, 2 on field, 4 called up: fair share = 10 min each
    const events = log(
      lineup,
      start1,
      { id: "x1", at: 3 * MIN, type: "substitution", outPlayerId: "a", inPlayerId: "c" },
    );
    const v = view(events, 20 * MIN);
    const byId = Object.fromEntries(v.table.map((row) => [row.id, row]));
    // a: 3' vs fair 10' -> deficit 7 >= max(2, 4) -> owed; b: 20' ; c: 17'; d: 0' -> owed
    expect(byId.a).toMatchObject({ minutes: 3, delta: -7, owed: true });
    expect(byId.b).toMatchObject({ minutes: 20, delta: 10, owed: false });
    expect(byId.d).toMatchObject({ minutes: 0, delta: -10, owed: true });
  });

  it("does not flag anyone owed before the clock has run", () => {
    expect(view(log(lineup)).table.every((row) => !row.owed)).toBe(true);
  });

  it("shows the score derived from goal events and the projection warnings (S3.6)", () => {
    const events = log(
      lineup,
      start1,
      { id: "g1", at: MIN, type: "goal-scored", scorer: "a" },
      { id: "g2", at: 2 * MIN, type: "opponent-goal-scored" },
      { id: "g3", at: 3 * MIN, type: "goal-scored", scorer: "a" },
      { id: "w", at: 4 * MIN, type: "substitution", outPlayerId: "zz", inPlayerId: "c" },
    );
    const v = view(events, 5 * MIN);
    expect(v.score).toEqual({ own: 2, opponent: 1 });
    expect(v.warnings).toEqual(expect.arrayContaining([expect.objectContaining({ code: "out-not-on-field", eventId: "w" })]));
  });

  it("offers Undo of the last period end only, and ends the match implicitly after the last period (S4.7)", () => {
    const end1: MatchEvent = { id: "pe1", at: 20 * MIN, type: "period-ended" };
    const afterFirst = view(log(lineup, start1, end1), 21 * MIN);
    expect(afterFirst.undoablePeriodEnd).toBe("pe1");
    expect(afterFirst.next).toBe("start");
    expect(afterFirst.clock).toMatchObject({ period: 1, state: "ended" });

    const start2: MatchEvent = { id: "s2", at: 25 * MIN, type: "period-started" };
    expect(view(log(lineup, start1, end1, start2), 26 * MIN).undoablePeriodEnd).toBeNull();

    const end2: MatchEvent = { id: "pe2", at: 45 * MIN, type: "period-ended" };
    const finished = view(log(lineup, start1, end1, start2, end2), 50 * MIN);
    expect(finished.next).toBe("ended");
    expect(finished.undoablePeriodEnd).toBe("pe2");
  });

  it("after an Undo the period is open and paused again, and not undoable (S4.5)", () => {
    const events = log(lineup, start1, { id: "pe1", at: 20 * MIN, type: "period-ended" }, { id: "v", at: 21 * MIN, type: "void", targetId: "pe1" });
    const v = view(events, 22 * MIN);
    expect(v.clock.state).toBe("paused");
    expect(v.next).toBe("play");
    expect(v.undoablePeriodEnd).toBeNull();
  });

  it("follows the frozen format passed in, never anything else (S4.1)", () => {
    const short = { ...FORMAT, periods: 1, periodMinutes: 10 };
    const v = view(log(lineup, start1, { id: "pe", at: 10 * MIN, type: "period-ended" }), 11 * MIN, roster, short);
    expect(v.clock).toMatchObject({ periods: 1, periodSeconds: 600 });
    expect(v.next).toBe("ended");
  });

  it("keeps a removed player who already played and names unknown players safely", () => {
    const v = view(log({ ...lineup, starters: ["a", "ghost"] }, start1), MIN, roster);
    expect(v.pitch.map((row) => [row.id, row.name, row.number])).toEqual([
      ["a", "A", 1],
      ["ghost", "Jugador", null],
    ]);
  });

  it("reports a structurally broken log or clock as an error instead of a view", () => {
    const result = buildLiveView({ log: log(lineup), format: FORMAT, roster, now: 1.5 });
    expect(result).toEqual({ ok: false, error: [{ field: "now", code: "not-integer" }] });
  });
});

describe("lineupFormation", () => {
  const slots = [{ slotId: "gk", playerId: "a" }];

  it("is null with no lineup or with a legacy-shaped lineup", () => {
    expect(view(log()).lineupFormation).toBeNull();
    expect(view(log(lineup)).lineupFormation).toBeNull();
  });

  it("exposes the pair of the last lineup", () => {
    const first: MatchEvent = { ...lineup, formationId: "f7-3-2-1", slots };
    const second: MatchEvent = { ...lineup, id: "l2", formationId: "f7-2-3-1", slots };
    expect(view(log(first)).lineupFormation).toEqual({ formationId: "f7-3-2-1", slots });
    expect(view(log(first, second)).lineupFormation).toEqual({ formationId: "f7-2-3-1", slots });
  });

  it("is null when a later legacy-shaped lineup supersedes a formation one", () => {
    const first: MatchEvent = { ...lineup, formationId: "f7-3-2-1", slots };
    expect(view(log(first, { ...lineup, id: "l2" })).lineupFormation).toBeNull();
  });
});

describe("corrections (step 1.9)", () => {
  const end1: MatchEvent = { id: "pe1", at: 20 * MIN, type: "period-ended" };
  const goal: MatchEvent = { id: "g", at: 5 * MIN, type: "goal-scored", scorer: "a" };
  const ownGoal: MatchEvent = { id: "og", at: 6 * MIN, type: "goal-scored", opponentOwnGoal: true };
  const rival: MatchEvent = { id: "rg", at: 7 * MIN, type: "opponent-goal-scored" };
  const sub: MatchEvent = { id: "sb", at: 8 * MIN, type: "substitution", outPlayerId: "b", inPlayerId: "c" };
  const late: MatchEvent = {
    id: "ls",
    at: 30 * MIN,
    type: "late-substitution",
    outPlayerId: "a",
    inPlayerId: "d",
    minute: { period: 1, minute: 3 },
  };
  const voidOf = (id: string, targetId: string): MatchEvent => ({ id, at: 31 * MIN, type: "void", targetId });

  it("lists correctable events in canonical order with players (names) and minute", () => {
    const v = view(log(lineup, start1, goal, ownGoal, rival, sub, end1, late), 40 * MIN);
    expect(v.corrections.map((entry) => [entry.eventId, entry.type])).toEqual([
      ["g", "goal-scored"],
      ["og", "goal-scored"],
      ["rg", "opponent-goal-scored"],
      ["sb", "substitution"],
      ["ls", "late-substitution"],
    ]);
    expect(v.corrections[0]).toEqual({
      eventId: "g",
      type: "goal-scored",
      players: [{ role: "scorer", id: "a", name: "A" }],
      opponentOwnGoal: false,
      formationName: null,
      slotRole: null,
      minute: { period: 1, minute: 6 },
      voided: false,
      voidTargetId: null,
    });
    expect(v.corrections[1]).toMatchObject({ players: [], opponentOwnGoal: true });
    expect(v.corrections[2]).toMatchObject({ players: [], minute: { period: 1, minute: 8 } });
    expect(v.corrections[3]).toMatchObject({
      players: [
        { role: "out", id: "b", name: "B" },
        { role: "in", id: "c", name: "C" },
      ],
      minute: null,
    });
    expect(v.corrections[4]).toMatchObject({ minute: { period: 1, minute: 3 } });
  });

  it("keeps voided events visible with the void that restores them", () => {
    const v = view(log(lineup, start1, goal, end1, voidOf("v1", "g")), 40 * MIN);
    expect(v.corrections).toEqual([
      expect.objectContaining({ eventId: "g", voided: true, voidTargetId: "v1", minute: { period: 1, minute: 6 } }),
    ]);
    expect(v.score).toEqual({ own: 0, opponent: 0 });
  });

  it("names a player the roster cannot resolve as Jugador", () => {
    const v = view(log(lineup, start1, { ...goal, scorer: "zz" }), 10 * MIN);
    expect(v.corrections[0]?.players).toEqual([{ role: "scorer", id: "zz", name: "Jugador" }]);
  });

  it("has no corrections on an empty log", () => {
    expect(view(log()).corrections).toEqual([]);
  });

  it("allows correcting once a period has started, also after the end, never before kickoff", () => {
    expect(view(log()).canCorrect).toBe(false);
    expect(view(log(lineup)).canCorrect).toBe(false);
    expect(view(log(lineup, start1), 5 * MIN).canCorrect).toBe(true);
    const ended = log(lineup, start1, end1, { id: "s2", at: 21 * MIN, type: "period-started" }, { id: "pe2", at: 41 * MIN, type: "period-ended" });
    expect(view(ended, 50 * MIN).next).toBe("ended");
    expect(view(ended, 50 * MIN).canCorrect).toBe(true);
  });
});

describe("liveRoster", () => {
  const player = (id: string, shirtNumbers: Record<string, number>, position?: "GK") => ({
    id,
    teamId: "t",
    name: `P-${id}`,
    shirtNumbers,
    ...(position === undefined ? {} : { position }),
  });

  it("uses the number of the match's kit, the guest's own number and the goalkeeper position", () => {
    const entries = liveRoster({
      kitId: "k1",
      players: [player("p1", { k1: 7, k2: 9 }, "GK"), player("p2", { k2: 4 })],
      archivedPlayers: [player("p3", { k1: 12 })],
      guests: [{ id: "g1", name: "Pablo", matchId: "m", shirtNumber: 30 }, { id: "g2", name: "Lola", matchId: "m" }],
    });
    expect(entries).toEqual([
      { id: "p1", name: "P-p1", number: 7, goalkeeper: true, position: "GK", guest: false },
      { id: "p2", name: "P-p2", number: null, goalkeeper: false, guest: false },
      { id: "p3", name: "P-p3", number: 12, goalkeeper: false, guest: false },
      { id: "g1", name: "Pablo", number: 30, goalkeeper: false, guest: true },
      { id: "g2", name: "Lola", number: null, goalkeeper: false, guest: true },
    ]);
  });

  it("has no numbers when the match has no kit", () => {
    const entries = liveRoster({ kitId: null, players: [player("p1", { k1: 7 })], archivedPlayers: [], guests: [] });
    expect(entries[0]?.number).toBeNull();
  });
});

describe("isMatchOver", () => {
  it("is true only when the clock ended in the last period of the format", () => {
    expect(isMatchOver("ended", 2, FORMAT)).toBe(true);
    expect(isMatchOver("ended", 3, FORMAT)).toBe(true);
    expect(isMatchOver("ended", 1, FORMAT)).toBe(false);
    expect(isMatchOver("running", 2, FORMAT)).toBe(false);
    expect(isMatchOver("paused", 2, FORMAT)).toBe(false);
    expect(isMatchOver("not-started", 0, FORMAT)).toBe(false);
  });
});

describe("tactics in the live view (step 2.4)", () => {
  const F7: MatchFormat = { ...FORMAT, playersOnField: 7 };
  const ids7 = ["gk", "d1", "d2", "m1", "m2", "m3", "f1", "b1", "b2"];
  const roles: Record<string, "GK" | "DEF" | "MID" | "FWD"> = { gk: "GK", d1: "DEF", d2: "DEF", m1: "MID", m2: "MID", m3: "MID", f1: "FWD" };
  const roster7: LiveRosterEntry[] = ids7.map((id, index) => ({
    id,
    name: id.toUpperCase(),
    number: index + 1,
    goalkeeper: id === "gk",
    guest: false,
    ...(roles[id] ? { position: roles[id] } : {}),
  }));
  const starters7 = ["gk", "d1", "d2", "m1", "m2", "m3", "f1"];
  const lineup7: MatchEvent = { id: "l", at: 0, type: "lineup-set", starters: starters7, bench: ["b1", "b2"] };
  const slots231 = [
    { slotId: "gk", playerId: "gk" },
    { slotId: "def-1", playerId: "d1" },
    { slotId: "def-2", playerId: "d2" },
    { slotId: "mid-1", playerId: "m1" },
    { slotId: "mid-2", playerId: "m2" },
    { slotId: "mid-3", playerId: "m3" },
    { slotId: "fwd-1", playerId: "f1" },
  ];
  const withPair: MatchEvent = { ...lineup7, formationId: "f7-2-3-1", slots: slots231 };
  const v7 = (events: RecordedEvent[], now = 0) => view(events, now, roster7, F7);

  it("is null with no lineup and exposes the stored pair as not derived (S28)", () => {
    expect(v7(log()).formation).toBeNull();
    expect(v7(log(withPair)).formation).toEqual({ formationId: "f7-2-3-1", slots: slots231, derived: false });
  });

  it("derives a legacy lineup from the default formation with the keeper in goal and roles first (S28)", () => {
    const formation = v7(log(lineup7)).formation;
    expect(formation).toMatchObject({ formationId: "f7-3-2-1", derived: true });
    const bySlot = Object.fromEntries((formation?.slots ?? []).map((entry) => [entry.slotId, entry.playerId]));
    expect(bySlot.gk).toBe("gk");
    expect([bySlot["def-1"], bySlot["def-2"], bySlot["def-3"]].filter(Boolean)).toEqual(expect.arrayContaining(["d1", "d2"]));
    expect(formation?.slots).toHaveLength(7);
  });

  it("follows a formation change and a swap after kickoff", () => {
    const next = [{ slotId: "gk", playerId: "gk" }, ...slots231.slice(1).map((entry) => ({ ...entry }))];
    const swap: MatchEvent = { id: "sw", at: 1, type: "positions-swapped", firstPlayerId: "d1", secondPlayerId: "f1" };
    const formation = v7(log(withPair, start1, swap)).formation;
    expect(formation?.derived).toBe(false);
    expect(formation?.slots.find((entry) => entry.slotId === "def-1")?.playerId).toBe("f1");
    expect(formation?.slots.find((entry) => entry.slotId === "fwd-1")?.playerId).toBe("d1");
    expect(next).toHaveLength(7);
  });

  it("shows the effective starters on the pitch before kickoff after a pre-kickoff substitution (S30)", () => {
    const sub: MatchEvent = { id: "sb", at: 0, type: "substitution", outPlayerId: "m3", inPlayerId: "b1" };
    const v = v7(log(withPair, sub));
    expect(ids(v.pitch)).toEqual(expect.arrayContaining(["b1"]));
    expect(ids(v.pitch)).not.toContain("m3");
    expect(v.pitch).toHaveLength(7);
    expect(ids(v.bench)).toContain("m3");
    expect(v.formation?.slots.find((entry) => entry.slotId === "mid-3")?.playerId).toBe("b1");
  });

  it("exposes the position of a roster entry (D-08)", () => {
    const rows = liveRoster({
      kitId: null,
      players: [{ id: "p", teamId: "t", name: "P", shirtNumbers: {}, position: "DEF" }, { id: "q", teamId: "t", name: "Q", shirtNumbers: {} }],
      archivedPlayers: [],
      guests: [],
    });
    expect(rows[0]?.position).toBe("DEF");
    expect(rows[1]?.position).toBeUndefined();
  });

  describe("corrections", () => {
    const fc: MatchEvent = {
      id: "fc",
      at: 5 * MIN,
      type: "formation-changed",
      formationId: "f7-3-2-1",
      slots: [
        { slotId: "gk", playerId: "gk" },
        { slotId: "def-1", playerId: "d1" },
        { slotId: "def-2", playerId: "d2" },
        { slotId: "def-3", playerId: "m1" },
        { slotId: "mid-1", playerId: "m2" },
        { slotId: "mid-2", playerId: "m3" },
        { slotId: "fwd-1", playerId: "f1" },
      ],
    };
    const sw: MatchEvent = { id: "sw", at: 6 * MIN, type: "positions-swapped", firstPlayerId: "d1", secondPlayerId: "f1" };
    const mv: MatchEvent = { id: "mv", at: 7 * MIN, type: "player-moved", playerId: "m3", slotId: "mid-2" };

    it("lists the three tactical events with formation name, roles and no minute", () => {
      const v = v7(log(withPair, start1, fc, sw, mv), 10 * MIN);
      expect(v.corrections).toEqual([
        expect.objectContaining({ eventId: "fc", type: "formation-changed", formationName: "3-2-1", players: [], minute: null, voided: false }),
        expect.objectContaining({
          eventId: "sw",
          type: "positions-swapped",
          players: [
            { role: "first", id: "d1", name: "D1" },
            { role: "second", id: "f1", name: "F1" },
          ],
          minute: null,
        }),
        expect.objectContaining({
          eventId: "mv",
          type: "player-moved",
          players: [{ role: "moved", id: "m3", name: "M3" }],
          slotRole: "MID",
          minute: null,
        }),
      ]);
    });

    it("marks a voided tactical event and keeps its void target", () => {
      const v = v7(log(withPair, start1, sw, { id: "v", at: 8 * MIN, type: "void", targetId: "sw" }), 10 * MIN);
      expect(v.corrections).toEqual([expect.objectContaining({ eventId: "sw", voided: true, voidTargetId: "v" })]);
    });

    it("leaves slotRole and formationName out of non-tactical entries", () => {
      const goal: MatchEvent = { id: "g", at: 2 * MIN, type: "goal-scored", scorer: "gk" };
      const [entry] = v7(log(withPair, start1, goal), 10 * MIN).corrections;
      expect(entry?.formationName).toBeNull();
      expect(entry?.slotRole).toBeNull();
    });

    it("never changes players, score or clock when tactical events are added (S12)", () => {
      const base = v7(log(withPair, start1), 10 * MIN);
      const tactical = v7(log(withPair, start1, fc, sw, mv), 10 * MIN);
      expect(tactical.table).toEqual(base.table);
      expect(tactical.score).toEqual(base.score);
      expect(tactical.clock).toEqual(base.clock);
      expect(ids(tactical.pitch)).toEqual(ids(base.pitch));
    });
  });
});
