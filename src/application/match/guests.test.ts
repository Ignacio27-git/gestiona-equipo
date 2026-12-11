import { describe, expect, it } from "vitest";

import type { Match } from "@/domain/match";
import { COACH, liveSetup } from "@/infrastructure/memory/match-fixture";

import { addGuest, listGuests } from "./guests";
import { saveMatch } from "./save-match";

type Setup = Awaited<ReturnType<typeof liveSetup>>;

const issues = (result: Awaited<ReturnType<typeof addGuest>>) =>
  !result.ok && result.error.kind === "invalid" ? result.error.issues.map((i) => [i.field, i.code]) : null;

async function newMatch(s: Setup, opponent = "Betis"): Promise<Match> {
  const result = await saveMatch(s.deps, COACH, { teamId: s.teamId, opponent, isHome: true, date: "2026-12-20" });
  if (!result.ok) throw new Error(`fixture failed: ${JSON.stringify(result.error)}`);
  return result.value;
}

const input = (s: Setup, match: Match, extra: Record<string, unknown> = {}) => ({
  teamId: s.teamId,
  matchId: match.id,
  name: "Pablo",
  ...extra,
});

describe("addGuest", () => {
  it("adds a guest to a match before kickoff and lists it (S2.1)", async () => {
    const s = await liveSetup();
    const match = await newMatch(s);

    const added = await addGuest(s.deps, COACH, input(s, match, { shirtNumber: 12 }));

    expect(added).toEqual({
      ok: true,
      value: { id: expect.stringMatching(/^[0-9a-f-]{36}$/), name: "Pablo", matchId: match.id, shirtNumber: 12 },
    });
    expect(await listGuests(s.deps, COACH, { teamId: s.teamId, matchId: match.id })).toEqual({
      ok: true,
      value: [added.ok ? added.value : null],
    });
  });

  it("still accepts a guest once the lineup is set, as long as no period has started", async () => {
    const s = await liveSetup();
    const match = await newMatch(s);
    await s.events.append(match.id, { id: "l1", at: 1_000, type: "lineup-set", starters: ["a"], bench: ["b"] });

    expect((await addGuest(s.deps, COACH, input(s, match))).ok).toBe(true);
  });

  it("trims the name and takes no shirt number when it is absent or null", async () => {
    const s = await liveSetup();
    const match = await newMatch(s);

    const absent = await addGuest(s.deps, COACH, input(s, match, { name: "  Lola  " }));
    const nulled = await addGuest(s.deps, COACH, input(s, match, { name: "Eva", shirtNumber: null }));

    expect(absent).toMatchObject({ ok: true, value: { name: "Lola" } });
    expect(absent.ok && "shirtNumber" in absent.value).toBe(false);
    expect(nulled.ok && "shirtNumber" in nulled.value).toBe(false);
  });

  it("rejects an empty or whitespace name and stores nothing (S2.2)", async () => {
    const s = await liveSetup();
    const match = await newMatch(s);

    for (const name of ["", "   ", undefined, 5]) {
      expect(issues(await addGuest(s.deps, COACH, input(s, match, { name })))).toEqual([["name", "required"]]);
    }
    expect(await s.guests.list(s.teamId, match.id)).toEqual([]);
  });

  it("reports an invalid shirt number together with a blank name", async () => {
    const s = await liveSetup();
    const match = await newMatch(s);

    expect(issues(await addGuest(s.deps, COACH, input(s, match, { name: " ", shirtNumber: 0 })))).toEqual([
      ["name", "required"],
      ["shirtNumber", "out-of-range"],
    ]);
    expect(issues(await addGuest(s.deps, COACH, input(s, match, { shirtNumber: "12" })))).toEqual([["shirtNumber", "not-integer"]]);
    expect(await s.guests.list(s.teamId, match.id)).toEqual([]);
  });

  it("refuses once a period has started, with a typed error and nothing stored", async () => {
    const s = await liveSetup();
    const match = await newMatch(s);
    await s.events.append(match.id, { id: "l1", at: 1_000, type: "lineup-set", starters: ["a"], bench: [] });
    await s.events.append(match.id, { id: "p1", at: 2_000, type: "period-started" });

    expect(await addGuest(s.deps, COACH, input(s, match))).toEqual({ ok: false, error: { kind: "match-started" } });
    expect(await s.guests.list(s.teamId, match.id)).toEqual([]);
  });

  it("refuses after a later period too, even when the first one has ended", async () => {
    const s = await liveSetup();
    const match = await newMatch(s);
    for (const [n, type] of [[1, "period-started"], [2, "period-ended"]] as const) {
      await s.events.append(match.id, { id: `p${n}`, at: n * 1_000, type });
    }

    expect(await addGuest(s.deps, COACH, input(s, match))).toEqual({ ok: false, error: { kind: "match-started" } });
  });

  it("answers not-found for an unknown, malformed or archived match", async () => {
    const s = await liveSetup();
    const match = await newMatch(s);
    const archived = await newMatch(s, "Sevilla");
    await s.matches.archive(s.teamId, archived.id);

    for (const matchId of ["10000000-0000-4000-8000-0000000000ff", "not-a-uuid", archived.id]) {
      expect(await addGuest(s.deps, COACH, { ...input(s, match), matchId })).toEqual({ ok: false, error: { kind: "not-found" } });
    }
    expect(await s.guests.list(s.teamId, archived.id)).toEqual([]);
  });

  it("answers not-found for a match of a team the viewer cannot see, and unauthenticated without a viewer", async () => {
    const s = await liveSetup({ visibleTeams: [] });
    const match = await newMatch(await liveSetup());

    expect(await addGuest(s.deps, COACH, input(s, match))).toEqual({ ok: false, error: { kind: "not-found" } });
    expect(await addGuest(s.deps, null, input(s, match))).toEqual({ ok: false, error: { kind: "unauthenticated" } });
  });

  it("answers unavailable, without backend text, when the guest store fails", async () => {
    const s = await liveSetup();
    const match = await newMatch(s);
    const broken = {
      ...s.deps,
      guests: {
        list: async () => {
          throw new Error("secret detail");
        },
        add: async () => {
          throw new Error("secret detail");
        },
      },
    };

    expect(await addGuest(broken, COACH, input(s, match))).toEqual({ ok: false, error: { kind: "unavailable" } });
    expect(await listGuests(broken, COACH, { teamId: s.teamId, matchId: match.id })).toEqual({
      ok: false,
      error: { kind: "unavailable" },
    });
  });
});

describe("listGuests", () => {
  it("lists the guests of this match only (S2.3)", async () => {
    const s = await liveSetup();
    const a = await newMatch(s, "Betis");
    const b = await newMatch(s, "Sevilla");
    await addGuest(s.deps, COACH, input(s, a, { name: "Pablo" }));

    expect(await listGuests(s.deps, COACH, { teamId: s.teamId, matchId: a.id })).toMatchObject({ ok: true, value: [{ name: "Pablo" }] });
    expect(await listGuests(s.deps, COACH, { teamId: s.teamId, matchId: b.id })).toEqual({ ok: true, value: [] });
  });

  it("answers not-found for an unknown match and unauthenticated without a viewer", async () => {
    const s = await liveSetup();

    expect(await listGuests(s.deps, COACH, { teamId: s.teamId, matchId: "10000000-0000-4000-8000-0000000000ff" })).toEqual({
      ok: false,
      error: { kind: "not-found" },
    });
    expect(await listGuests(s.deps, null, { teamId: s.teamId, matchId: "x" })).toEqual({
      ok: false,
      error: { kind: "unauthenticated" },
    });
  });
});
