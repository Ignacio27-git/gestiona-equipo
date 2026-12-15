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

describe("narrowLayout (rows of five or six become two staggered sub-rows)", () => {
  const place = (id: string) => narrowLayout(byId(id));
  const row = (id: string, role: Formation["slots"][number]["role"]) =>
    byId(id)
      .slots.filter((slot) => slot.role === role)
      .map((slot) => ({ slot, spot: place(id).get(slot.id) as NarrowPlace }));

  test("a six-player row becomes 3 + 3 in two bands, alternating left to right (outer-left forward)", () => {
    const mids = row("f11-3-6-1", "MID");
    expect(mids).toHaveLength(6);
    const ys = mids.map(({ spot }) => spot.y);
    expect(new Set(ys).size).toBe(2);
    const [front, back] = [Math.min(...ys), Math.max(...ys)];
    expect(mids.map(({ spot }) => (spot.y === front ? "front" : "back"))).toEqual(["front", "back", "front", "back", "front", "back"]);
    expect(mids.filter(({ spot }) => spot.y === front)).toHaveLength(3);
    expect(mids.filter(({ spot }) => spot.y === back)).toHaveLength(3);
    expect(mids.every(({ spot }) => spot.split)).toBe(true);
    // Left to right, every player stands further right than the previous one.
    const xs = mids.map(({ spot }) => spot.x);
    expect([...xs].sort((a, b) => a - b)).toEqual(xs);
    expect(Math.min(...xs)).toBeGreaterThanOrEqual(0.17);
    expect(Math.max(...xs)).toBeLessThanOrEqual(0.83);
  });

  test("a five-player row becomes 2 + 3: the three (outer pair and centre) advance, the inner two stay back", () => {
    const defs = row("f11-5-3-2", "DEF");
    expect(defs).toHaveLength(5);
    const ys = defs.map(({ spot }) => spot.y);
    const [front, back] = [Math.min(...ys), Math.max(...ys)];
    expect(front).toBeLessThan(back);
    expect(defs.map(({ spot }) => (spot.y === front ? "front" : "back"))).toEqual(["front", "back", "front", "back", "front"]);
  });

  test("the other rows keep their x and take their own band (4 bands for 3-6-1)", () => {
    const f = byId("f11-3-6-1");
    const spots = place("f11-3-6-1");
    const defs = f.slots.filter((slot) => slot.role === "DEF").map((slot) => spots.get(slot.id));
    const fwd = spots.get("fwd-1");
    const gk = spots.get("gk");
    expect(new Set(defs.map((spot) => spot?.y))).toEqual(new Set([0.76]));
    expect(defs.map((spot) => spot?.x)).toEqual(f.slots.filter((slot) => slot.role === "DEF").map((slot) => slot.x));
    expect(defs.every((spot) => spot?.split === false)).toBe(true);
    expect(fwd).toEqual({ x: 0.5, y: 0.22, split: false });
    expect(gk).toEqual({ x: 0.5, y: 0.94, split: false });
    const bands = new Set([...spots.values()].map((spot) => spot.y));
    expect([...bands].sort()).toEqual([0.22, 0.4, 0.58, 0.76, 0.94]);
  });

  test.each(["f11-3-6-1", "f11-3-5-2", "f11-5-3-2", "f11-5-4-1", "f11-5-2-3"])("%s splits exactly its row of five or six", (id) => {
    const spots = place(id);
    const splitIds = [...spots.entries()].filter(([, spot]) => spot.split).map(([slotId]) => slotId);
    expect(splitIds).toHaveLength(id === "f11-3-6-1" ? 6 : 5);
  });

  test.each(["f11-4-4-2", "f11-4-3-3", "f11-4-2-3-1", "f11-3-4-3", "f7-3-2-1", "f8-3-3-1"])(
    "%s has no row of five or more: the narrow layout is the catalog layout",
    (id) => {
      const f = byId(id);
      const spots = place(id);
      for (const slot of f.slots) expect(spots.get(slot.id)).toEqual({ x: slot.x, y: slot.y, split: false });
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
