import { describe, expect, it } from "vitest";

import { COACH, matchSetup } from "@/infrastructure/memory/match-fixture";

import { archiveMatch } from "./archive-match";
import { listCalendar } from "./list-calendar";
import { restoreMatch } from "./restore-match";
import { saveMatch } from "./save-match";

type Setup = Awaited<ReturnType<typeof matchSetup>>;

async function add(s: Setup, opponent = "Betis") {
  const result = await saveMatch(s.deps, COACH, { teamId: s.teamId, opponent, isHome: true, date: "2026-12-27" });
  if (!result.ok) throw new Error("setup failed");
  return result.value;
}

const input = (s: Setup, matchId: string) => ({ teamId: s.teamId, matchId });
const notFound = { ok: false, error: { kind: "not-found" } };

describe("archiveMatch", () => {
  it("archives a match: it leaves the calendar but its row stays (S8.1)", async () => {
    const s = await matchSetup();
    const match = await add(s);

    expect((await archiveMatch(s.deps, COACH, input(s, match.id))).ok).toBe(true);

    const view = await listCalendar(s.deps, COACH, s.teamId);
    expect(view.ok && [view.value.upcoming.length, view.value.played.length, view.value.archived.length]).toEqual([0, 0, 1]);
    expect((await s.matches.find(s.teamId, match.id))?.archived).toBe(true);
  });

  it("is idempotent: archiving twice succeeds and does not touch the store again (S8.2)", async () => {
    const s = await matchSetup();
    const match = await add(s);
    let archiveCalls = 0;
    const counting = { ...s.matches, archive: async (...args: Parameters<typeof s.matches.archive>) => { archiveCalls += 1; return s.matches.archive(...args); } };
    const deps = { ...s.deps, matches: counting };

    expect((await archiveMatch(deps, COACH, input(s, match.id))).ok).toBe(true);
    expect((await archiveMatch(deps, COACH, input(s, match.id))).ok).toBe(true);

    expect(archiveCalls).toBe(1);
  });

  it("answers not-found for an unknown match, another team's match and a non-member (S10.5)", async () => {
    const s = await matchSetup();
    const other = await s.seedTeam("Alevín");
    const foreign = await saveMatch(s.deps, COACH, { teamId: other.teamId, opponent: "F", isHome: true, date: "2026-12-27" });
    if (!foreign.ok) throw new Error("setup failed");
    const hidden = await matchSetup({ visibleTeams: [] });

    expect(await archiveMatch(s.deps, COACH, input(s, "00000000-0000-4000-8000-0000000000ff"))).toEqual(notFound);
    expect(await archiveMatch(s.deps, COACH, input(s, foreign.value.id))).toEqual(notFound);
    expect(await archiveMatch(hidden.deps, COACH, input(hidden, foreign.value.id))).toEqual(notFound);
    expect((await s.matches.find(other.teamId, foreign.value.id))?.archived).toBe(false);
  });

  it("answers unauthenticated without a viewer", async () => {
    const s = await matchSetup();
    const match = await add(s);
    expect(await archiveMatch(s.deps, null, input(s, match.id))).toEqual({ ok: false, error: { kind: "unauthenticated" } });
    expect((await s.matches.find(s.teamId, match.id))?.archived).toBe(false);
  });
});

describe("restoreMatch", () => {
  it("brings an archived match back to the calendar and makes it editable again (R8, S8.4)", async () => {
    const s = await matchSetup();
    const match = await add(s);
    await archiveMatch(s.deps, COACH, input(s, match.id));

    expect((await restoreMatch(s.deps, COACH, input(s, match.id))).ok).toBe(true);

    const view = await listCalendar(s.deps, COACH, s.teamId);
    expect(view.ok && view.value.upcoming.map((m) => m.opponent)).toEqual(["Betis"]);
    const edited = await saveMatch(s.deps, COACH, { teamId: s.teamId, matchId: match.id, opponent: "Renamed", isHome: true, date: "2026-12-27" });
    expect(edited.ok && edited.value.opponent).toBe("Renamed");
  });

  it("is idempotent for an active match and not-found for unknown or foreign ones", async () => {
    const s = await matchSetup();
    const match = await add(s);
    expect((await restoreMatch(s.deps, COACH, input(s, match.id))).ok).toBe(true);
    expect(await restoreMatch(s.deps, COACH, input(s, "00000000-0000-4000-8000-0000000000ff"))).toEqual(notFound);
    const hidden = await matchSetup({ visibleTeams: [] });
    expect(await restoreMatch(hidden.deps, COACH, input(hidden, match.id))).toEqual(notFound);
  });
});
