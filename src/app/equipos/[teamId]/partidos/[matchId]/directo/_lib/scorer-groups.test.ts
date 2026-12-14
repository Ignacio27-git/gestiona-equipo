import { describe, expect, test } from "vitest";

import { scorerGroups } from "@/app/equipos/[teamId]/partidos/[matchId]/directo/_lib/scorer-groups";

const row = (id: string, guest = false, number: number | null = null) => ({
  id,
  name: id.toUpperCase(),
  number,
  goalkeeper: false,
  guest,
  seconds: 0,
  minutes: 0,
  delta: 0,
  owed: false,
});

describe("scorerGroups", () => {
  test("pitch and bench keep the view order and leave guests out", () => {
    const groups = scorerGroups({ pitch: [row("b"), row("g1", true), row("a", false, 7)], bench: [row("d"), row("g2", true), row("c")] }, [
      row("a", false, 7),
      row("b"),
      row("c"),
      row("d"),
      row("g2", true),
      row("g1", true),
    ]);
    expect(groups.pitch.map((player) => player.id)).toEqual(["b", "a"]);
    expect(groups.bench.map((player) => player.id)).toEqual(["d", "c"]);
  });

  test("guests come in roster order wherever they are", () => {
    const groups = scorerGroups({ pitch: [row("g1", true)], bench: [row("g2", true)] }, [row("g2", true), row("a"), row("g1", true)]);
    expect(groups.guests.map((player) => player.id)).toEqual(["g2", "g1"]);
  });

  test("carries the shirt number", () => {
    expect(scorerGroups({ pitch: [row("a", false, 7)], bench: [] }, []).pitch[0]).toEqual({ id: "a", name: "A", number: 7 });
  });
});
