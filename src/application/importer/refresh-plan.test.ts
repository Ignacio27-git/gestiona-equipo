import { describe, expect, it } from "vitest";

import { buildRefreshPlan, type IncomingMatch, type IncomingPlayer } from "./refresh-plan";
import { matchRef, playerRef } from "./source-ref";
import type { SourceMatchRow, SourcePlayerRow, SourceState } from "./team-importer";

const inPlayer = (name: string, sourceRef: string | null = playerRef(name)): IncomingPlayer => ({ name, sourceRef });
const inMatch = (opponent: string, date: string, isHome = true, round: number | null = 1): IncomingMatch => ({
  opponent,
  isHome,
  date,
  round,
  sourceRef: matchRef({ round, isHome, opponent }),
});

let nextId = 0;
const rowPlayer = (name: string, sourceRef: string | null, archived = false): SourcePlayerRow => ({
  id: `p${(nextId += 1)}`,
  name,
  sourceRef,
  archived,
});
const rowMatch = (
  opponent: string,
  date: string,
  sourceRef: string | null,
  extra: Partial<Pick<SourceMatchRow, "isHome" | "round" | "archived" | "hasEvents">> = {},
): SourceMatchRow => ({
  id: `m${(nextId += 1)}`,
  opponent,
  date,
  isHome: extra.isHome ?? true,
  round: extra.round ?? 1,
  sourceRef,
  archived: extra.archived ?? false,
  hasEvents: extra.hasEvents ?? false,
});

const state = (players: SourcePlayerRow[] = [], matches: SourceMatchRow[] = []): SourceState => ({ players, matches });
const incoming = (players: IncomingPlayer[] = [], matches: IncomingMatch[] = [], fixturesWithoutDate = 0) => ({
  players,
  matches,
  fixturesWithoutDate,
});

describe("buildRefreshPlan: additions (step 5)", () => {
  it("lists new players and new matches with their refs, in page order (RR-2 S1)", () => {
    const plan = buildRefreshPlan(
      incoming([inPlayer("Ana"), inPlayer("Berta")], [inMatch("Rival CF", "2027-01-10")]),
      state([rowPlayer("Clara", playerRef("Clara"))], []),
    );

    expect(plan.additions.players).toEqual([
      { name: "Ana", sourceRef: "p:ana" },
      { name: "Berta", sourceRef: "p:berta" },
    ]);
    expect(plan.additions.matches).toEqual([
      { opponent: "Rival CF", isHome: true, date: "2027-01-10", round: 1, sourceRef: "m:1:h:rival cf" },
    ]);
    expect(plan.links).toEqual({ players: [], matches: [] });
  });

  it("adds everything for a team with no rows and warns about nothing (RR-17 S4)", () => {
    const plan = buildRefreshPlan(
      incoming([inPlayer("Ana"), inPlayer("Berta")], [inMatch("Rival CF", "2027-01-10"), inMatch("Otro", "2027-01-17", false, 2)]),
      state(),
    );

    expect(plan.additions.players).toHaveLength(2);
    expect(plan.additions.matches).toHaveLength(2);
    expect(plan.links).toEqual({ players: [], matches: [] });
    expect(plan.warnings).toEqual([]);
  });

  it("counts fixtures without a date and never adds them (RR-14)", () => {
    const plan = buildRefreshPlan(incoming([], [inMatch("Rival CF", "2027-01-10")], 3), state());

    expect(plan.fixturesWithoutDate).toBe(3);
    expect(plan.additions.matches).toHaveLength(1);
  });

  it("is the same for the same inputs (RR-2 S3)", () => {
    const data = incoming([inPlayer("Ana")], [inMatch("Rival CF", "2027-01-10")]);
    const current = state([rowPlayer("Zoe", "p:zoe")], []);

    expect(buildRefreshPlan(data, current)).toEqual(buildRefreshPlan(data, current));
  });
});

describe("buildRefreshPlan: step 1 (the ref is already stored)", () => {
  it("skips a renamed player silently (RR-10 S2)", () => {
    const plan = buildRefreshPlan(incoming([inPlayer("Ana Lopez")]), state([rowPlayer("Ana L.", "p:ana lopez")]));

    expect(plan.additions.players).toEqual([]);
    expect(plan.links.players).toEqual([]);
    expect(plan.warnings).toEqual([]);
  });

  it("skips an archived row that holds the ref, without a warning", () => {
    const plan = buildRefreshPlan(incoming([inPlayer("Ana")]), state([rowPlayer("Ana", "p:ana", true)]));

    expect(plan.additions.players).toEqual([]);
    expect(plan.warnings).toEqual([]);
  });

  it("skips a re-dated active match and warns that the date changed upstream, carrying hasEvents (RR-7 S2)", () => {
    const plan = buildRefreshPlan(
      incoming([], [inMatch("Rival CF", "2027-02-14")]),
      state([], [rowMatch("Rival CF", "2027-01-10", "m:1:h:rival cf", { hasEvents: true })]),
    );

    expect(plan.additions.matches).toEqual([]);
    expect(plan.links.matches).toEqual([]);
    expect(plan.warnings).toEqual([
      {
        kind: "match-date-changed",
        match: { opponent: "Rival CF", isHome: true, date: "2027-01-10", round: 1 },
        upstreamDate: "2027-02-14",
        hasEvents: true,
      },
    ]);
  });

  it("does not warn when the dates agree or the row is archived", () => {
    const same = buildRefreshPlan(incoming([], [inMatch("Rival CF", "2027-01-10")]), state([], [rowMatch("Rival CF", "2027-01-10", "m:1:h:rival cf")]));
    const archived = buildRefreshPlan(
      incoming([], [inMatch("Rival CF", "2027-02-14")]),
      state([], [rowMatch("Rival CF", "2027-01-10", "m:1:h:rival cf", { archived: true })]),
    );

    expect(same.warnings).toEqual([]);
    expect(archived.warnings).toEqual([]);
    expect(archived.additions.matches).toEqual([]);
  });
});

describe("buildRefreshPlan: step 2 (an active different ref wins, P2)", () => {
  it("warns ref-conflict and neither links nor adds, even with an unlinked candidate (RR-7 S5, S8)", () => {
    const plan = buildRefreshPlan(
      incoming([inPlayer("Ana", "p:new ana")]),
      state([rowPlayer("Ana", "p:old ana"), rowPlayer("ana", null)]),
    );

    expect(plan.warnings).toEqual([
      { kind: "ref-conflict", item: { entity: "player", name: "Ana" } },
      { kind: "player-missing", player: { name: "Ana" } },
    ]);
    expect(plan.links.players).toEqual([]);
    expect(plan.additions.players).toEqual([]);
  });

  it("applies the same precedence to matches", () => {
    const plan = buildRefreshPlan(
      incoming([], [inMatch("Rival CF", "2027-01-10", true, 9)]),
      state([], [rowMatch("Rival CF", "2027-01-10", "m:5:h:rival cf", { round: 5 }), rowMatch("rival cf", "2027-01-10", null)]),
    );

    expect(plan.warnings).toEqual([
      { kind: "ref-conflict", item: { entity: "match", opponent: "Rival CF", isHome: true, date: "2027-01-10", round: 9 } },
      { kind: "match-missing", match: { opponent: "Rival CF", isHome: true, date: "2027-01-10", round: 5 }, hasEvents: false },
    ]);
    expect(plan.links.matches).toEqual([]);
    expect(plan.additions.matches).toEqual([]);
  });

  it("stays silent for an archived row with a different ref (final resolution b)", () => {
    const plan = buildRefreshPlan(incoming([inPlayer("Ana", "p:new ana")]), state([rowPlayer("Ana", "p:old ana", true)]));

    expect(plan.warnings).toEqual([]);
    expect(plan.additions.players).toEqual([]);
    expect(plan.links.players).toEqual([]);
  });
});

describe("buildRefreshPlan: step 3 (link or ambiguity)", () => {
  it("links the single unlinked active player, naming our row (RR-2)", () => {
    const solo = rowPlayer("jose  perez", null);
    const plan = buildRefreshPlan(incoming([inPlayer("José Pérez")]), state([solo]));

    expect(plan.links.players).toEqual([{ id: solo.id, name: "jose  perez", sourceRef: "p:jose perez" }]);
    expect(plan.additions.players).toEqual([]);
    expect(plan.warnings).toEqual([]);
  });

  it("links a match with events and carries hasEvents (RR-6)", () => {
    const played = rowMatch("Rival CF", "2027-01-10", null, { hasEvents: true });
    const plan = buildRefreshPlan(incoming([], [inMatch("RIVAL CF", "2027-01-10")]), state([], [played]));

    expect(plan.links.matches).toEqual([
      { id: played.id, opponent: "Rival CF", isHome: true, date: "2027-01-10", round: 1, sourceRef: "m:1:h:rival cf", hasEvents: true },
    ]);
  });

  it("does not link a match whose date or side differs: it is a new match", () => {
    const plan = buildRefreshPlan(
      incoming([], [inMatch("Rival CF", "2027-01-17")]),
      state([], [rowMatch("Rival CF", "2027-01-10", null), rowMatch("Rival CF", "2027-01-17", null, { isHome: false })]),
    );

    expect(plan.links.matches).toEqual([]);
    expect(plan.additions.matches).toHaveLength(1);
  });

  it("warns ambiguous for two unlinked active rows and neither links nor adds (RR-7 S6)", () => {
    const plan = buildRefreshPlan(incoming([inPlayer("Ana")]), state([rowPlayer("Ana", null), rowPlayer("ANA", null)]));

    expect(plan.warnings).toEqual([{ kind: "ambiguous", item: { entity: "player", name: "Ana" } }]);
    expect(plan.links.players).toEqual([]);
    expect(plan.additions.players).toEqual([]);
  });

  it("links the active unlinked row when an archived one shares the key (A1)", () => {
    const active = rowPlayer("Ana", null);
    const plan = buildRefreshPlan(incoming([inPlayer("Ana")]), state([rowPlayer("Ana", null, true), active]));

    expect(plan.links.players).toEqual([{ id: active.id, name: "Ana", sourceRef: "p:ana" }]);
  });
});

describe("buildRefreshPlan: step 4 (archived or null-ref duplicates are silent)", () => {
  it("skips an archived-only natural key silently, never linking or adding it (RR-5 S3)", () => {
    const plan = buildRefreshPlan(incoming([inPlayer("Ana")]), state([rowPlayer("Ana", null, true)]));

    expect(plan).toMatchObject({ additions: { players: [] }, links: { players: [] }, warnings: [] });
  });

  it("treats a match without a round as a natural-key duplicate: skipped, never linked, no warning", () => {
    const manual = rowMatch("Rival CF", "2027-01-10", null, { round: null });
    const plan = buildRefreshPlan(incoming([], [inMatch("Rival CF", "2027-01-10", true, null)]), state([], [manual]));

    expect(plan.links.matches).toEqual([]);
    expect(plan.additions.matches).toEqual([]);
    expect(plan.warnings).toEqual([]);
  });

  it("skips a match without a round that duplicates an archived one", () => {
    const plan = buildRefreshPlan(
      incoming([], [inMatch("Rival CF", "2027-01-10", true, null)]),
      state([], [rowMatch("Rival CF", "2027-01-10", null, { archived: true })]),
    );

    expect(plan.additions.matches).toEqual([]);
  });

  it("adds a match without a round when nothing matches, with a null ref (final resolution a)", () => {
    const plan = buildRefreshPlan(incoming([], [inMatch("Rival CF", "2027-01-10", true, null)]), state());

    expect(plan.additions.matches).toEqual([
      { opponent: "Rival CF", isHome: true, date: "2027-01-10", round: null, sourceRef: null },
    ]);
  });

  it("does not raise a conflict for a null ref against a row that has a ref (it is a duplicate)", () => {
    const plan = buildRefreshPlan(
      incoming([], [inMatch("Rival CF", "2027-01-10", true, null)]),
      state([], [rowMatch("Rival CF", "2027-01-10", "m:1:h:rival cf")]),
    );

    expect(plan.warnings).toEqual([
      { kind: "match-missing", match: { opponent: "Rival CF", isHome: true, date: "2027-01-10", round: 1 }, hasEvents: false },
    ]);
    expect(plan.additions.matches).toEqual([]);
    expect(plan.links.matches).toEqual([]);
  });
});

describe("buildRefreshPlan: in-payload duplicates and the working set", () => {
  it("lets the first duplicate win silently", () => {
    const plan = buildRefreshPlan(incoming([inPlayer("Ana"), inPlayer("ANA")]), state());

    expect(plan.additions.players).toEqual([{ name: "Ana", sourceRef: "p:ana" }]);
    expect(plan.warnings).toEqual([]);
  });

  it("sees a row linked earlier in the same run: a later copy of the item is skipped silently", () => {
    const solo = rowPlayer("Ana", null);
    const plan = buildRefreshPlan(incoming([inPlayer("Ana"), { name: "ana", sourceRef: "p:ana" }]), state([solo]));

    expect(plan.links.players).toEqual([{ id: solo.id, name: "Ana", sourceRef: "p:ana" }]);
    expect(plan.warnings).toEqual([]);
    expect(plan.additions.players).toEqual([]);
  });

  it("sees a null-ref match added earlier in the same run", () => {
    const plan = buildRefreshPlan(
      incoming([], [inMatch("Rival CF", "2027-01-10", true, null), inMatch("rival  cf", "2027-01-10", true, null)]),
      state(),
    );

    expect(plan.additions.matches).toHaveLength(1);
  });
});

describe("buildRefreshPlan: missing upstream (RR-7 S1, S3, S4)", () => {
  it("warns for an active linked player that RFAF no longer lists, and leaves manual-only players alone", () => {
    const plan = buildRefreshPlan(
      incoming([inPlayer("Ana")]),
      state([rowPlayer("Ana", "p:ana"), rowPlayer("Gone", "p:gone"), rowPlayer("Manual Only", null), rowPlayer("Old", "p:old", true)]),
    );

    expect(plan.warnings).toEqual([{ kind: "player-missing", player: { name: "Gone" } }]);
  });

  it("warns for an active linked match that RFAF no longer lists, carrying hasEvents", () => {
    const plan = buildRefreshPlan(
      incoming([], [inMatch("Rival CF", "2027-01-10")]),
      state([], [
        rowMatch("Rival CF", "2027-01-10", "m:1:h:rival cf"),
        rowMatch("Gone FC", "2027-03-01", "m:7:a:gone fc", { isHome: false, round: 7, hasEvents: true }),
        rowMatch("Manual FC", "2027-03-08", null),
      ]),
    );

    expect(plan.warnings).toEqual([
      { kind: "match-missing", match: { opponent: "Gone FC", isHome: false, date: "2027-03-01", round: 7 }, hasEvents: true },
    ]);
  });

  it("does not report a row that was linked in this same run as missing", () => {
    const plan = buildRefreshPlan(incoming([inPlayer("Ana")]), state([rowPlayer("Ana", null)]));

    expect(plan.warnings).toEqual([]);
  });
});

describe("buildRefreshPlan: idempotence (RR-10)", () => {
  it("proposes nothing when the plan is applied and planned again", () => {
    const data = incoming(
      [inPlayer("Ana"), inPlayer("Berta"), inPlayer("Null Name", null)],
      [inMatch("Rival CF", "2027-01-10"), inMatch("Sin Ronda", "2027-01-17", true, null)],
    );
    const current = state([rowPlayer("Ana", null)], [rowMatch("Rival CF", "2027-01-10", null)]);
    const first = buildRefreshPlan(data, current);
    expect(first.links.players).toHaveLength(1);
    expect(first.links.matches).toHaveLength(1);
    expect(first.additions.players).toHaveLength(2);
    expect(first.additions.matches).toHaveLength(1);

    const applied = state(
      [
        { ...current.players[0]!, sourceRef: "p:ana" },
        ...first.additions.players.map((p, i) => ({ id: `new-p${i}`, name: p.name, sourceRef: p.sourceRef, archived: false })),
      ],
      [
        { ...current.matches[0]!, sourceRef: "m:1:h:rival cf" },
        ...first.additions.matches.map((m, i) => ({ id: `new-m${i}`, ...m, archived: false, hasEvents: false })),
      ],
    );
    const second = buildRefreshPlan(data, applied);

    expect(second.additions).toEqual({ players: [], matches: [] });
    expect(second.links).toEqual({ players: [], matches: [] });
  });
});
