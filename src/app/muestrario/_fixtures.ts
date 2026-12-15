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

/** Players of the interactive formation demo: eleven on the pitch (the first N of a smaller format) and three on the bench. */
type DemoPlayer = {
  id: string;
  number: number;
  name: string;
  minutes: number;
  delta: number;
  owed: boolean;
  goalkeeper: boolean;
};

const demo = (id: string, number: number, name: string, minutes: number, delta: number, owed = false, goalkeeper = false): DemoPlayer => ({
  id,
  number,
  name,
  minutes,
  delta,
  owed,
  goalkeeper,
});

export const FORMATION_PITCH: DemoPlayer[] = [
  demo("d1", 1, "Hugo R.", 21, 1, false, true),
  demo("d2", 2, "Adrián B.", 20, 0),
  demo("d3", 3, "Martín C.", 21, 2),
  demo("d4", 4, "Leo M.", 21, 1),
  demo("d5", 5, "Nico F.", 18, 0),
  demo("d6", 6, "Iker L.", 17, -1),
  demo("d7", 7, "Mateo G.", 20, 0),
  demo("d8", 8, "Lucas V.", 21, 3),
  demo("d9", 9, "Dani S.", 18, 0),
  demo("d10", 10, "Álex P.", 12, -2, true),
  demo("d11", 11, "Pablo T.", 15, 2),
];

export const FORMATION_BENCH: DemoPlayer[] = [
  demo("b12", 12, "Bruno H.", 4, -5, true),
  demo("b13", 13, "Sergio D.", 6, -3),
  demo("b14", 14, "Dario N.", 9, -1),
];
