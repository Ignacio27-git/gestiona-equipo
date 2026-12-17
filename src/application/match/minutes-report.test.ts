import { describe, expect, it } from "vitest";

import type { MatchEvent, RecordedEvent } from "@/domain/match";
import type { MatchFormat } from "@/domain/team";

import type { LiveRosterEntry } from "./live-view";
import { buildMinutesReport, formatMinSec, slugFileName, type MinutesReport, type MinutesReportMeta } from "./minutes-report";

const FORMAT: MatchFormat = {
  playersOnField: 2,
  periods: 2,
  periodMinutes: 25,
  substitutions: { reentry: true, maxSubstitutions: { kind: "unlimited" } },
};

const ROSTER: LiveRosterEntry[] = [
  { id: "p1", name: "Lucas", number: 7, goalkeeper: true, guest: false },
  { id: "p2", name: "Álvaro", number: null, goalkeeper: false, guest: false },
  { id: "g1", name: "Invitado Uno", number: 9, goalkeeper: false, guest: true },
  { id: "b1", name: "Banquillo", number: 4, goalkeeper: false, guest: false },
];

/** 2026-12-13 09:30 UTC = 10:30 in Madrid (a Sunday). */
const KICKOFF = Date.UTC(2026, 11, 13, 9, 30);

const META: MinutesReportMeta = {
  ownName: "Benjamín A",
  rivalName: "Atlético Güéjar",
  date: "2026-12-13",
  kickoffAt: KICKOFF,
  competition: "4ª Andaluza",
  round: 12,
};

const lineup: MatchEvent = { id: "l", at: 0, type: "lineup-set", starters: ["p1", "p2"], bench: ["g1", "b1"] };
const played: MatchEvent[] = [
  lineup,
  { id: "s1", at: 0, type: "period-started" },
  { id: "e1", at: 630_000, type: "period-ended" },
  { id: "s2", at: 700_000, type: "period-started" },
  { id: "sub", at: 1_000_000, type: "substitution", outPlayerId: "p2", inPlayerId: "g1" },
  { id: "e2", at: 1_330_000, type: "period-ended" },
];

const log = (...events: MatchEvent[]): RecordedEvent[] => events.map((event, index) => ({ ...event, sequence: index + 1 }));

function report(events: MatchEvent[], meta: MinutesReportMeta = META, roster: LiveRosterEntry[] = ROSTER): MinutesReport {
  const result = buildMinutesReport({ log: log(...events), format: FORMAT, roster, meta });
  if (result.kind !== "ready") throw new Error("expected a ready report");
  return result.report;
}

describe("formatMinSec", () => {
  it("formats seconds as mm:ss with minutes uncapped", () => {
    expect(formatMinSec(630)).toBe("10:30");
    expect(formatMinSec(5)).toBe("00:05");
    expect(formatMinSec(0)).toBe("00:00");
    expect(formatMinSec(4503)).toBe("75:03");
  });
});

describe("slugFileName", () => {
  it("builds a lowercase ascii slug with the date (S2.4a)", () => {
    expect(slugFileName("Benjamín A", "Atlético Güéjar", "2026-12-13")).toBe("benjamin-a-vs-atletico-guejar-2026-12-13.pdf");
  });

  it("strips the n-tilde accent and collapses separators without edge hyphens", () => {
    expect(slugFileName("  --Peña  Real!! ", "C.D. (Niño) ", "2026-01-02")).toBe("pena-real-vs-c-d-nino-2026-01-02.pdf");
  });
});

describe("buildMinutesReport", () => {
  it("is not-ended until the last period of the format has ended", () => {
    const base = (events: MatchEvent[]) => buildMinutesReport({ log: log(...events), format: FORMAT, roster: ROSTER, meta: META });
    expect(base([])).toEqual({ kind: "not-ended" });
    expect(base([lineup])).toEqual({ kind: "not-ended" });
    expect(base(played.slice(0, 2))).toEqual({ kind: "not-ended" });
    expect(base(played.slice(0, 3))).toEqual({ kind: "not-ended" });
    expect(base(played.slice(0, 4))).toEqual({ kind: "not-ended" });
    expect(base(played).kind).toBe("ready");
  });

  it("has the title, the score line without goals and the legend", () => {
    const r = report([
      ...played,
      { id: "g", at: 800_000, type: "goal-scored", scorer: "p1" },
      { id: "o", at: 900_000, type: "opponent-goal-scored" },
      { id: "o2", at: 950_000, type: "opponent-goal-scored" },
    ]);
    expect(r.title).toBe("Informe de minutos");
    expect(r.scoreLine).toBe("Benjamín A 1 – 2 Atlético Güéjar");
    expect(r.legend).toBe("POR = portero · INV = invitado");
    expect(r).not.toHaveProperty("goals");
    expect(JSON.stringify(r)).not.toContain("Gol rival");
  });

  it("drops a voided goal from the score", () => {
    const r = report([...played, { id: "g", at: 800_000, type: "goal-scored", scorer: "p1" }, { id: "v", at: 1_400_000, type: "void", targetId: "g" }]);
    expect(r.scoreLine).toBe("Benjamín A 0 – 0 Atlético Güéjar");
  });

  it("uses the Madrid date and kickoff time, competition and round (S2.1a)", () => {
    expect(report(played).details).toEqual(["domingo, 13 de diciembre de 2026 · 10:30", "4ª Andaluza · Jornada 12"]);
  });

  it("shows the date only when the kickoff is unknown and omits absent competition and round (S2.1b)", () => {
    const r = report(played, { ...META, kickoffAt: null, competition: null, round: null });
    expect(r.details).toEqual(["domingo, 13 de diciembre de 2026"]);
  });

  it("shows only the round or only the competition when one is missing", () => {
    expect(report(played, { ...META, competition: null }).details[1]).toBe("Jornada 12");
    expect(report(played, { ...META, round: null }).details[1]).toBe("4ª Andaluza");
  });

  it("takes the date from the Madrid kickoff, not UTC (S2.1c / S2.4b)", () => {
    const lateNight = Date.UTC(2026, 11, 13, 23, 30); // 00:30 on the 14th in Madrid
    const r = report(played, { ...META, kickoffAt: lateNight });
    expect(r.details[0]).toBe("lunes, 14 de diciembre de 2026 · 00:30");
    expect(r.fileName).toBe("benjamin-a-vs-atletico-guejar-2026-12-14.pdf");
  });

  it("names the file with the match date", () => {
    expect(report(played).fileName).toBe("benjamin-a-vs-atletico-guejar-2026-12-13.pdf");
  });

  it("lists the columns with one per period and the total", () => {
    expect(report(played).columns).toEqual(["Dorsal", "Jugador", "1ª P", "2ª P", "Total"]);
  });

  it("lists one row per player in projection order with mm:ss times and marks (S2.3)", () => {
    expect(report(played).rows).toEqual([
      ["7", "Lucas (POR)", "10:30", "10:30", "21:00"],
      ["—", "Álvaro", "10:30", "05:00", "15:30"],
      ["9", "Invitado Uno (INV)", "00:00", "05:30", "05:30"],
      ["4", "Banquillo", "00:00", "00:00", "00:00"],
    ]);
  });

  it("can carry both marks", () => {
    const roster = ROSTER.map((entry) => (entry.id === "p1" ? { ...entry, guest: true } : entry));
    expect(report(played, META, roster).rows[0]?.[1]).toBe("Lucas (POR) (INV)");
  });

  it("still lists a player the roster cannot resolve", () => {
    const rows = report(played, META, ROSTER.filter((entry) => entry.id !== "p2")).rows;
    expect(rows[1]).toEqual(["—", "Jugador", "10:30", "05:00", "15:30"]);
  });

  it("keeps the effects of voided substitutions out", () => {
    const withVoid = report([...played, { id: "v", at: 1_400_000, type: "void", targetId: "sub" }]);
    expect(withVoid.rows[1]).toEqual(["—", "Álvaro", "10:30", "10:30", "21:00"]);
    expect(withVoid.rows[2]).toEqual(["9", "Invitado Uno (INV)", "00:00", "00:00", "00:00"]);
  });

  it("adds a column for an extra period and totals the displayed periods", () => {
    const extra = [
      ...played,
      { id: "s3", at: 1_400_000, type: "period-started" } as MatchEvent,
      { id: "e3", at: 1_700_000, type: "period-ended" } as MatchEvent,
    ];
    const r = report(extra);
    expect(r.columns).toEqual(["Dorsal", "Jugador", "1ª P", "2ª P", "3ª P", "Total"]);
    expect(r.rows[0]).toEqual(["7", "Lucas (POR)", "10:30", "10:30", "05:00", "26:00"]);
  });
});

describe("tactical events and the report (S42)", () => {
  it("builds the same report with or without tactical events", () => {
    const tactical: MatchEvent[] = [
      { id: "sw", at: 100_000, type: "positions-swapped", firstPlayerId: "p1", secondPlayerId: "p2" },
      { id: "mv", at: 200_000, type: "player-moved", playerId: "p1", slotId: "def-1" },
      { id: "fc", at: 300_000, type: "formation-changed", formationId: "f2-x", slots: [{ slotId: "gk", playerId: "p1" }] },
    ];
    const [first, ...rest] = played;
    const withTactics = [first as MatchEvent, rest[0] as MatchEvent, ...tactical, ...rest.slice(1)];
    expect(report(withTactics)).toEqual(report(played));
  });
});
