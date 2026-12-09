// Fictional data only (no real players, clubs or RFAF data). Values are fixed so the page is deterministic.
export type FixturePlayer = {
  number: number;
  name: string;
  minutes: number;
  delta: number;
  owed: boolean;
  goalkeeper: boolean;
};

const player = (
  number: number,
  name: string,
  minutes: number,
  delta: number,
  owed = false,
  goalkeeper = false,
): FixturePlayer => ({ number, name, minutes, delta, owed, goalkeeper });

/** Pitch lines from attack to goalkeeper, as in the live-match reference. */
export const PITCH_LINES: FixturePlayer[][] = [
  [player(8, "Lucas V.", 21, 3)],
  [player(9, "Dani S.", 18, 0), player(3, "Martín C.", 21, 2)],
  [player(4, "Leo M.", 21, 1), player(10, "Álex P.", 12, -2), player(7, "Mateo G.", 20, 0)],
  [player(1, "Hugo R.", 21, 1, false, true)],
];

export const BENCH: FixturePlayer[] = [
  player(12, "Bruno H.", 4, -5, true),
  player(2, "Adrián B.", 9, -2),
  player(5, "Nico F.", 11, 0),
  player(6, "Iker L.", 13, 1),
  player(11, "Pablo T.", 15, 2),
];

export const MATCH = {
  seconds: 1294,
  period: "1.ª parte",
  periodLength: "30'",
  home: { name: "CD Vega", goals: 2 },
  away: { name: "Atlético Sierra", goals: 1 },
};

export const LONG_NAME = "Bartolomé Fernández de la Vega y Montenegro";
