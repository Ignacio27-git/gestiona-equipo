import { describe, expect, test } from "vitest";

import { FORMATIONS, formationsFor } from "@/application/team/presentation";
import type { Formation } from "@/domain/formation";

import { pitchDensity, roleLabel, roleName, slotStyle } from "./pitch-layout";

const byId = (id: string): Formation => {
  const found = FORMATIONS.find((formation) => formation.id === id);
  if (!found) throw new Error(`missing ${id}`);
  return found;
};

describe("pitchDensity", () => {
  test.each(["f11-4-4-2", "f11-4-2-3-1", "f11-3-5-2", "f11-5-3-2", "f11-3-6-1", "f11-3-4-3"])(
    "%s is compact: a row of four or more players",
    (id) => {
      expect(pitchDensity(byId(id))).toBe("compact");
    },
  );

  test("every F11 formation is compact", () => {
    const f11 = formationsFor(11);
    expect(f11).toHaveLength(9);
    for (const formation of f11) expect(pitchDensity(formation)).toBe("compact");
  });

  test.each(["f7-3-2-1", "f7-2-2-2", "f8-3-3-1", "f8-3-1-3"])("%s stays regular: three rows of at most three", (id) => {
    expect(pitchDensity(byId(id))).toBe("regular");
  });

  test("four outfield rows make a pitch compact even when no row has four players", () => {
    const fourRows: Formation = {
      id: "x",
      name: "x",
      playersOnField: 7,
      slots: [
        { id: "gk", role: "GK", x: 0.5, y: 0.92 },
        { id: "def-1", role: "DEF", x: 0.5, y: 0.76 },
        { id: "mid-1", role: "MID", x: 0.5, y: 0.58 },
        { id: "mid-2", role: "MID", x: 0.5, y: 0.4 },
        { id: "fwd-1", role: "FWD", x: 0.5, y: 0.22 },
      ],
    };
    expect(pitchDensity(fourRows)).toBe("compact");
  });
});

describe("role labels", () => {
  test.each([
    ["GK", "POR", "portero"],
    ["DEF", "DEF", "defensa"],
    ["MID", "MED", "medio"],
    ["FWD", "DEL", "delantero"],
  ] as const)("%s reads %s on the pitch and «%s» for screen readers", (role, label, name) => {
    expect(roleLabel(role)).toBe(label);
    expect(roleName(role)).toBe(name);
  });
});

describe("slotStyle", () => {
  test("exposes the slot coordinates as unitless custom properties (y = 1 is the own goal)", () => {
    const slots = byId("f7-3-2-1").slots;
    expect(slots.map((slot) => slotStyle(slot))).toContainEqual({ "--slot-x": 0.5, "--slot-y": 0.92 });
    expect(slotStyle(slots.find((slot) => slot.id === "fwd-1") as Formation["slots"][number])).toEqual({
      "--slot-x": 0.5,
      "--slot-y": 0.3,
    });
  });

  test("keeps each slot's own x for a row", () => {
    const row = byId("f7-3-2-1").slots.filter((slot) => slot.role === "DEF");
    expect(row.map((slot) => slotStyle(slot)["--slot-x"])).toEqual([0.25, 0.5, 0.75]);
  });
});
