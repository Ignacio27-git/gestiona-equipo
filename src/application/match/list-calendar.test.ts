import { describe, expect, it } from "vitest";

import { COACH, matchSetup } from "@/infrastructure/memory/match-fixture";

import { getMatch } from "./get-match";
import { listCalendar } from "./list-calendar";
import { saveMatch } from "./save-match";

type Setup = Awaited<ReturnType<typeof matchSetup>>;

async function add(s: Setup, opponent: string, date: string, time?: string) {
  const result = await saveMatch(s.deps, COACH, { teamId: s.teamId, opponent, isHome: true, date, time });
  if (!result.ok) throw new Error(`setup failed: ${JSON.stringify(result.error)}`);
  return result.value;
}

async function calendar(s: Setup) {
  const result = await listCalendar(s.deps, COACH, s.teamId);
  if (!result.ok) throw new Error(`calendar failed: ${JSON.stringify(result.error)}`);
  return result.value;
}

const opponents = (matches: readonly { opponent: string }[]) => matches.map((m) => m.opponent);

describe("listCalendar", () => {
  it("splits upcoming and played around the Madrid day of the injected clock (S5.5)", async () => {
    const s = await matchSetup({ now: Date.UTC(2026, 11, 20, 10, 0) });
    await add(s, "Yesterday", "2026-12-19");
    await add(s, "Tomorrow", "2026-12-21");

    const view = await calendar(s);

    expect(opponents(view.played)).toEqual(["Yesterday"]);
    expect(opponents(view.upcoming)).toEqual(["Tomorrow"]);
    expect(view.archived).toEqual([]);
  });

  it("keeps today's matches upcoming, timed or date-only, until Madrid midnight (S5.1, S5.2, S5.4)", async () => {
    const s = await matchSetup({ now: Date.UTC(2026, 11, 20, 22, 30) });
    await add(s, "Late", "2026-12-20", "23:00");
    await add(s, "Early", "2026-12-20", "09:00");
    await add(s, "Tbc", "2026-12-20");

    expect(opponents((await calendar(s)).upcoming)).toEqual(["Early", "Late", "Tbc"]);

    s.clock.current = Date.UTC(2026, 11, 20, 23, 30);
    const after = await calendar(s);
    expect(opponents(after.played)).toEqual(["Late", "Early", "Tbc"]);
    expect(after.upcoming).toEqual([]);
  });

  it("lists archived matches apart, most recent first, and in neither section (S5.6)", async () => {
    const s = await matchSetup();
    const old = await add(s, "Old", "2026-10-01");
    const newer = await add(s, "Newer", "2026-11-01");
    await add(s, "Kept", "2026-12-27");
    await s.matches.archive(s.teamId, old.id);
    await s.matches.archive(s.teamId, newer.id);

    const view = await calendar(s);

    expect(opponents(view.archived)).toEqual(["Newer", "Old"]);
    expect(opponents(view.upcoming)).toEqual(["Kept"]);
    expect(view.played).toEqual([]);
  });

  it("moves a match from upcoming to played when its date is edited into the past (S7.1)", async () => {
    const s = await matchSetup();
    const match = await add(s, "Betis", "2026-12-27");
    expect(opponents((await calendar(s)).upcoming)).toEqual(["Betis"]);

    await saveMatch(s.deps, COACH, { teamId: s.teamId, matchId: match.id, opponent: "Betis", isHome: true, date: "2026-12-01" });

    const view = await calendar(s);
    expect(opponents(view.played)).toEqual(["Betis"]);
    expect(view.upcoming).toEqual([]);
  });

  it("returns the team so the screens can name kits, active or archived", async () => {
    const s = await matchSetup();
    const view = await calendar(s);
    expect(view.team.kits.map((kit) => kit.name)).toEqual(["Home"]);
  });

  it("answers not-found for a non-member, unauthenticated without a viewer", async () => {
    const hidden = await matchSetup({ visibleTeams: [] });
    expect(await listCalendar(hidden.deps, COACH, hidden.teamId)).toEqual({ ok: false, error: { kind: "not-found" } });
    expect(await listCalendar(hidden.deps, null, hidden.teamId)).toEqual({ ok: false, error: { kind: "unauthenticated" } });
  });
});

describe("getMatch", () => {
  it("resolves an active and an archived match with its state", async () => {
    const s = await matchSetup();
    const match = await add(s, "Betis", "2026-12-27");
    const active = await getMatch(s.deps, COACH, { teamId: s.teamId, matchId: match.id });
    expect(active.ok && [active.value.match.opponent, active.value.archived]).toEqual(["Betis", false]);

    await s.matches.archive(s.teamId, match.id);
    const archived = await getMatch(s.deps, COACH, { teamId: s.teamId, matchId: match.id });
    expect(archived.ok && archived.value.archived).toBe(true);
  });

  it("answers not-found for an unknown id, a match of another team and a non-member (S10.5, S13.3)", async () => {
    const s = await matchSetup();
    const other = await s.seedTeam("Alevín");
    const foreign = await saveMatch(s.deps, COACH, { teamId: other.teamId, opponent: "F", isHome: true, date: "2026-12-27" });
    if (!foreign.ok) throw new Error("setup failed");

    const notFound = { ok: false, error: { kind: "not-found" } };
    expect(await getMatch(s.deps, COACH, { teamId: s.teamId, matchId: "00000000-0000-4000-8000-0000000000ff" })).toEqual(notFound);
    expect(await getMatch(s.deps, COACH, { teamId: s.teamId, matchId: foreign.value.id })).toEqual(notFound);
    const hidden = await matchSetup({ visibleTeams: [] });
    expect(await getMatch(hidden.deps, COACH, { teamId: hidden.teamId, matchId: foreign.value.id })).toEqual(notFound);
  });
});
