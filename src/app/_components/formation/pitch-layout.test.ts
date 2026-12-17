import { describe, expect, test } from "vitest";

import { FORMATIONS, formationsFor } from "@/application/team/presentation";
import type { Formation } from "@/domain/formation";

import { narrowLayout, narrowStyle, pitchDensity, roleLabel, roleName, slotStyle, type NarrowPlace } from "./pitch-layout";

const byId = (id: string): Formation => {
  const found = FORMATIONS.find((formation) => formation.id === id);
  if (!found) throw new Error(`missing ${id}`);
  return found;
};

describe("pitchDensity", () => {
  test.each(["f11-4-4-2", "f11-4-2-3-1", "f11-3-5-2", "f11-5-3-2", "f11-3-6-1", "f11-3-4-3"])(
    "%s is dense: a row of four or more players",
    (id) => {
      expect(pitchDensity(byId(id))).toBe("dense");
    },
  );

  test("every F11 formation is dense", () => {
    const f11 = formationsFor(11);
    expect(f11).toHaveLength(9);
    for (const formation of f11) expect(pitchDensity(formation)).toBe("dense");
  });

  test.each(["f7-3-2-1", "f7-2-2-2", "f8-3-3-1", "f8-3-1-3"])("%s stays regular: three rows of at most three", (id) => {
    expect(pitchDensity(byId(id))).toBe("regular");
  });

  test("four outfield rows make a pitch dense even when no row has four players", () => {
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
    expect(pitchDensity(fourRows)).toBe("dense");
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
    expect(slots.map((slot) => slotStyle(slot))).toContainEqual({ "--slot-x": 0.5, "--slot-y": 0.94 });
    expect(slotStyle(slots.find((slot) => slot.id === "fwd-1") as Formation["slots"][number])).toEqual({
      "--slot-x": 0.5,
      "--slot-y": 0.2,
    });
  });

  test("keeps each slot's own x for a row", () => {
    const row = byId("f7-3-2-1").slots.filter((slot) => slot.role === "DEF");
    expect(row.map((slot) => slotStyle(slot)["--slot-x"])).toEqual([0.17, 0.5, 0.83]);
  });
});

describe("narrowLayout (aligned sub-rows, full pitch height)", () => {
  const place = (id: string) => narrowLayout(byId(id));
  const row = (id: string, role: Formation["slots"][number]["role"]) =>
    byId(id)
      .slots.filter((slot) => slot.role === role)
      .map((slot) => ({ slot, spot: place(id).get(slot.id) as NarrowPlace }));
  const bandsOf = (id: string) => [...new Set([...place(id).values()].map((spot) => spot.y))].sort((a, b) => a - b);

  test("a six-player row becomes two rows of three on the same columns (left-to-right pairs stacked)", () => {
    const mids = row("f11-3-6-1", "MID");
    expect(mids).toHaveLength(6);
    expect(mids.every(({ spot }) => spot.split)).toBe(true);
    const ys = [...new Set(mids.map(({ spot }) => spot.y))].sort((a, b) => a - b);
    expect(ys).toHaveLength(2);
    const [front, back] = ys as [number, number];
    expect(mids.map(({ spot }) => spot.x)).toEqual([0.17, 0.17, 0.5, 0.5, 0.83, 0.83]);
    expect(mids.map(({ spot }) => (spot.y === front ? "front" : "back"))).toEqual(["front", "back", "front", "back", "front", "back"]);
    // Inside each sub-row the players keep their left-to-right order on the three shared columns.
    for (const y of [front, back]) expect(mids.filter(({ spot }) => spot.y === y).map(({ spot }) => spot.x)).toEqual([0.17, 0.5, 0.83]);
  });

  test("a five-player row becomes a row of three (front) plus a row of two centred between the columns (back)", () => {
    const defs = row("f11-5-3-2", "DEF");
    expect(defs).toHaveLength(5);
    const ys = [...new Set(defs.map(({ spot }) => spot.y))].sort((a, b) => a - b);
    expect(ys).toHaveLength(2);
    const [front, back] = ys as [number, number];
    expect(defs.filter(({ spot }) => spot.y === front).map(({ spot }) => spot.x)).toEqual([0.17, 0.5, 0.83]);
    expect(defs.filter(({ spot }) => spot.y === back).map(({ spot }) => spot.x)).toEqual([0.33, 0.67]);
    expect(defs.map(({ spot }) => (spot.y === front ? "front" : "back"))).toEqual(["front", "back", "front", "back", "front"]);
  });

  test.each(FORMATIONS.map((f) => f.id))("%s spreads its bands evenly from a top band at 0.08 to the goalkeeper at 0.94", (id) => {
    const bands = bandsOf(id);
    expect(bands[0]).toBeCloseTo(0.08, 2);
    expect(bands[bands.length - 1]).toBeCloseTo(0.94, 3);
    const gaps = bands.slice(1).map((y, i) => y - (bands[i] as number));
    for (const gap of gaps) expect(gap).toBeCloseTo(gaps[0] as number, 2);
  });

  test("3-6-1: five bands (forward, two midfield sub-rows, defence, keeper); unsplit rows keep their x", () => {
    const f = byId("f11-3-6-1");
    const spots = place("f11-3-6-1");
    expect(bandsOf("f11-3-6-1")).toHaveLength(5);
    const defs = f.slots.filter((slot) => slot.role === "DEF").map((slot) => spots.get(slot.id));
    expect(defs.map((spot) => spot?.x)).toEqual(f.slots.filter((slot) => slot.role === "DEF").map((slot) => slot.x));
    expect(defs.every((spot) => spot?.split === false)).toBe(true);
    expect(spots.get("fwd-1")?.x).toBe(0.5);
    expect(spots.get("fwd-1")?.y).toBeCloseTo(0.08, 2);
    expect(spots.get("gk")).toEqual({ x: 0.5, y: 0.94, split: false });
  });

  test.each(["f11-3-6-1", "f11-3-5-2", "f11-5-3-2", "f11-5-4-1", "f11-5-2-3"])("%s splits exactly its row of five or six", (id) => {
    const spots = place(id);
    const splitIds = [...spots.entries()].filter(([, spot]) => spot.split).map(([slotId]) => slotId);
    expect(splitIds).toHaveLength(id === "f11-3-6-1" ? 6 : 5);
  });

  test.each(["f11-4-4-2", "f11-4-3-3", "f11-4-2-3-1", "f11-3-4-3", "f7-3-2-1", "f8-3-3-1"])(
    "%s has no split row: x is the catalog x, only the bands stretch over the pitch",
    (id) => {
      const f = byId(id);
      const spots = place(id);
      for (const slot of f.slots) {
        expect(spots.get(slot.id)?.x).toBe(slot.x);
        expect(spots.get(slot.id)?.split).toBe(false);
      }
    },
  );

  test("every catalog formation keeps one distinct place per slot", () => {
    for (const f of FORMATIONS) {
      const spots = narrowLayout(f);
      expect(spots.size).toBe(f.slots.length);
      expect(new Set([...spots.values()].map((spot) => `${spot.x}/${spot.y}`)).size).toBe(f.slots.length);
    }
  });
});

describe("narrowStyle", () => {
  test("exposes the narrow place as custom properties next to the wide ones", () => {
    expect(narrowStyle({ x: 0.3, y: 0.58, split: true })).toEqual({ "--slot-xn": 0.3, "--slot-yn": 0.58 });
  });
});
