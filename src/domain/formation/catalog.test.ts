import { describe, expect, it } from "vitest";
import { defaultFormationFor, FORMATIONS, findFormation, formationsFor } from "./catalog";
import { validateFormation } from "./formation";
import { PLAYERS_ON_FIELD_OPTIONS } from "@/domain/team/match-format";

/** Stable contract (append-only): formation id -> slot ids in order. Adding an entry is a deliberate edit here. */
const EXPECTED_IDS: readonly (readonly [string, string])[] = [
  ["f7-3-2-1", "gk def-1 def-2 def-3 mid-1 mid-2 fwd-1"],
  ["f7-2-3-1", "gk def-1 def-2 mid-1 mid-2 mid-3 fwd-1"],
  ["f7-3-1-2", "gk def-1 def-2 def-3 mid-1 fwd-1 fwd-2"],
  ["f7-2-2-2", "gk def-1 def-2 mid-1 mid-2 fwd-1 fwd-2"],
  ["f8-3-3-1", "gk def-1 def-2 def-3 mid-1 mid-2 mid-3 fwd-1"],
  ["f8-3-2-2", "gk def-1 def-2 def-3 mid-1 mid-2 fwd-1 fwd-2"],
  ["f8-2-3-2", "gk def-1 def-2 mid-1 mid-2 mid-3 fwd-1 fwd-2"],
  ["f8-3-1-3", "gk def-1 def-2 def-3 mid-1 fwd-1 fwd-2 fwd-3"],
  ["f11-4-4-2", "gk def-1 def-2 def-3 def-4 mid-1 mid-2 mid-3 mid-4 fwd-1 fwd-2"],
  ["f11-4-3-3", "gk def-1 def-2 def-3 def-4 mid-1 mid-2 mid-3 fwd-1 fwd-2 fwd-3"],
  ["f11-4-2-3-1", "gk def-1 def-2 def-3 def-4 mid-1 mid-2 mid-3 mid-4 mid-5 fwd-1"],
  ["f11-3-5-2", "gk def-1 def-2 def-3 mid-1 mid-2 mid-3 mid-4 mid-5 fwd-1 fwd-2"],
  ["f11-3-6-1", "gk def-1 def-2 def-3 mid-1 mid-2 mid-3 mid-4 mid-5 mid-6 fwd-1"],
  ["f11-3-4-3", "gk def-1 def-2 def-3 mid-1 mid-2 mid-3 mid-4 fwd-1 fwd-2 fwd-3"],
  ["f11-5-3-2", "gk def-1 def-2 def-3 def-4 def-5 mid-1 mid-2 mid-3 fwd-1 fwd-2"],
  ["f11-5-4-1", "gk def-1 def-2 def-3 def-4 def-5 mid-1 mid-2 mid-3 mid-4 fwd-1"],
  ["f11-5-2-3", "gk def-1 def-2 def-3 def-4 def-5 mid-1 mid-2 fwd-1 fwd-2 fwd-3"],
];

const NAMES = {
  7: ["3-2-1", "2-3-1", "3-1-2", "2-2-2"],
  8: ["3-3-1", "3-2-2", "2-3-2", "3-1-3"],
  11: ["4-4-2", "4-3-3", "4-2-3-1", "3-5-2", "3-6-1", "3-4-3", "5-3-2", "5-4-1", "5-2-3"],
} as const;

describe("catalog ids", () => {
  it("holds exactly the stable formation and slot ids, in order", () => {
    expect(FORMATIONS.map((f) => [f.id, f.slots.map((s) => s.id).join(" ")])).toEqual(EXPECTED_IDS);
  });

  it("uses ASCII ids and unique formation ids", () => {
    const ids = FORMATIONS.map((f) => f.id);
    expect(ids).toHaveLength(17);
    expect(new Set(ids).size).toBe(17);
    for (const formation of FORMATIONS) {
      expect(formation.id).toMatch(/^[a-z0-9-]+$/);
      for (const slot of formation.slots) expect(slot.id).toMatch(/^[a-z0-9-]+$/);
    }
  });
});

describe("catalog and allowed team sizes", () => {
  it("covers exactly the players-on-field options a team can choose", () => {
    const sizes = [...new Set(FORMATIONS.map((f) => f.playersOnField))].sort((a, b) => a - b);
    expect(sizes).toEqual([...PLAYERS_ON_FIELD_OPTIONS]);
  });
});

describe("formationsFor", () => {
  it.each([7, 8, 11] as const)("lists the formations of %i players in the confirmed order", (count) => {
    const list = formationsFor(count);
    expect(list.map((f) => f.name)).toEqual(NAMES[count]);
    expect(list.every((f) => f.playersOnField === count && f.slots.length === count)).toBe(true);
  });

  it.each([0, 1, 5, 6, 9, 10, 12, -1, 1.5, NaN, Infinity])("returns an empty list for %s without throwing", (count) => {
    expect(formationsFor(count)).toEqual([]);
  });

  it("does not let a caller corrupt the catalog through a returned list", () => {
    const list = formationsFor(7) as unknown[];
    list.push("junk");
    list.length = 0;
    expect(formationsFor(7).map((f) => f.name)).toEqual(NAMES[7]);
  });

  it("keeps the names unique within each count", () => {
    for (const count of [7, 8, 11]) {
      const names = formationsFor(count).map((f) => f.name);
      expect(new Set(names).size).toBe(names.length);
    }
  });
});

describe("defaultFormationFor", () => {
  it.each([
    [7, "3-2-1"],
    [8, "3-3-1"],
    [11, "4-4-2"],
  ])("returns the first formation of %i players", (count, name) => {
    expect(defaultFormationFor(count)?.name).toBe(name);
    expect(defaultFormationFor(count)).toBe(formationsFor(count)[0]);
  });

  it("returns undefined for an unsupported count", () => {
    expect(defaultFormationFor(9)).toBeUndefined();
    expect(defaultFormationFor(NaN)).toBeUndefined();
  });
});

describe("catalog coordinates", () => {
  const find = (id: string) => FORMATIONS.find((f) => f.id === id);

  it("places f7-3-2-1 exactly", () => {
    expect(find("f7-3-2-1")).toEqual({
      id: "f7-3-2-1",
      name: "3-2-1",
      playersOnField: 7,
      slots: [
        { id: "gk", role: "GK", x: 0.5, y: 0.94 },
        { id: "def-1", role: "DEF", x: 0.17, y: 0.68 },
        { id: "def-2", role: "DEF", x: 0.5, y: 0.68 },
        { id: "def-3", role: "DEF", x: 0.83, y: 0.68 },
        { id: "mid-1", role: "MID", x: 0.333, y: 0.44 },
        { id: "mid-2", role: "MID", x: 0.667, y: 0.44 },
        { id: "fwd-1", role: "FWD", x: 0.5, y: 0.2 },
      ],
    });
  });

  it("places f11-4-2-3-1 with five MID in two y bands on the four-row grid", () => {
    expect(find("f11-4-2-3-1")).toEqual({
      id: "f11-4-2-3-1",
      name: "4-2-3-1",
      playersOnField: 11,
      slots: [
        { id: "gk", role: "GK", x: 0.5, y: 0.94 },
        { id: "def-1", role: "DEF", x: 0.2, y: 0.76 },
        { id: "def-2", role: "DEF", x: 0.4, y: 0.76 },
        { id: "def-3", role: "DEF", x: 0.6, y: 0.76 },
        { id: "def-4", role: "DEF", x: 0.8, y: 0.76 },
        { id: "mid-1", role: "MID", x: 0.333, y: 0.58 },
        { id: "mid-2", role: "MID", x: 0.667, y: 0.58 },
        { id: "mid-3", role: "MID", x: 0.17, y: 0.4 },
        { id: "mid-4", role: "MID", x: 0.5, y: 0.4 },
        { id: "mid-5", role: "MID", x: 0.83, y: 0.4 },
        { id: "fwd-1", role: "FWD", x: 0.5, y: 0.22 },
      ],
    });
  });

  it("spreads a row of six to the edges (x = 0.08 + i * 0.84 / 5)", () => {
    const mids = find("f11-3-6-1")?.slots.filter((s) => s.role === "MID");
    expect(mids?.map((s) => s.x)).toEqual([0.08, 0.248, 0.416, 0.584, 0.752, 0.92]);
  });

  it("spreads a row of five to the edges (x = 0.08 + i * 0.84 / 4)", () => {
    const mids = find("f11-3-5-2")?.slots.filter((s) => s.role === "MID");
    expect(mids?.map((s) => s.x)).toEqual([0.08, 0.29, 0.5, 0.71, 0.92]);
  });

  it("spreads a row of three wider (0.17, 0.5, 0.83) so regular magnets do not overlap", () => {
    const defs = find("f8-3-3-1")?.slots.filter((s) => s.role === "DEF");
    expect(defs?.map((s) => s.x)).toEqual([0.17, 0.5, 0.83]);
  });

  it("keeps rows of four or fewer evenly spaced inside the pitch", () => {
    const defs = find("f11-4-4-2")?.slots.filter((s) => s.role === "DEF");
    expect(defs?.map((s) => s.x)).toEqual([0.2, 0.4, 0.6, 0.8]);
  });

  it("spreads the three-row y bands so regular magnets (84px) stay apart on a 360px phone", () => {
    const bands = (id: string) => [...new Set(find(id)?.slots.filter((s) => s.role !== "GK").map((s) => s.y))];
    expect(bands("f7-2-3-1")).toEqual([0.68, 0.44, 0.2]);
    expect(bands("f8-3-1-3")).toEqual([0.68, 0.44, 0.2]);
    expect(bands("f11-4-3-3")).toEqual([0.68, 0.44, 0.2]);
  });

  describe.each(FORMATIONS.map((f) => [f.id, f] as const))("%s", (_id, formation) => {
    const outfield = formation.slots.filter((s) => s.role !== "GK");
    const ys = (role: string) => formation.slots.filter((s) => s.role === role).map((s) => s.y);

    it("puts the goalkeeper at (0.5, 0.94), lower than everyone else", () => {
      const gk = formation.slots.filter((s) => s.role === "GK");
      expect(gk).toEqual([{ id: "gk", role: "GK", x: 0.5, y: 0.94 }]);
      expect(Math.max(...outfield.map((s) => s.y))).toBeLessThan(0.94);
    });

    it("orders the lines DEF below MID below FWD", () => {
      expect(Math.min(...ys("DEF"))).toBeGreaterThan(Math.max(...ys("MID")));
      expect(Math.min(...ys("MID"))).toBeGreaterThan(Math.max(...ys("FWD")));
    });

    it("keeps x ascending and symmetric inside every row", () => {
      const rows = new Map<number, number[]>();
      for (const slot of outfield) rows.set(slot.y, [...(rows.get(slot.y) ?? []), slot.x]);
      expect(rows.size).toBeGreaterThanOrEqual(3);
      for (const xs of rows.values()) {
        expect([...xs].sort((a, b) => a - b)).toEqual(xs);
        expect(new Set(xs).size).toBe(xs.length);
        xs.forEach((x, i) => expect(x + (xs[xs.length - 1 - i] ?? NaN)).toBeCloseTo(1, 2));
      }
    });

    it("keeps every coordinate in [0, 1] and passes the validator", () => {
      for (const slot of formation.slots) {
        expect(slot.x).toBeGreaterThanOrEqual(0);
        expect(slot.x).toBeLessThanOrEqual(1);
        expect(slot.y).toBeGreaterThanOrEqual(0);
        expect(slot.y).toBeLessThanOrEqual(1);
      }
      expect(validateFormation(formation, formation.playersOnField)).toEqual({ ok: true, value: formation });
    });

    it("has role counts matching its name", () => {
      const digits = formation.name.split("-").map(Number);
      const def = digits[0];
      const fwd = digits[digits.length - 1];
      const mid = digits.slice(1, -1).reduce((a, b) => a + b, 0);
      const count = (role: string) => formation.slots.filter((s) => s.role === role).length;
      expect([count("GK"), count("DEF"), count("MID"), count("FWD")]).toEqual([1, def, mid, fwd]);
    });
  });
});

describe("catalog immutability", () => {
  it("is frozen at every depth", () => {
    expect(Object.isFrozen(FORMATIONS)).toBe(true);
    for (const formation of FORMATIONS) {
      expect(Object.isFrozen(formation)).toBe(true);
      expect(Object.isFrozen(formation.slots)).toBe(true);
      for (const slot of formation.slots) expect(Object.isFrozen(slot)).toBe(true);
    }
  });

  it("throws when a formation, its slots or a slot is mutated", () => {
    const formation = FORMATIONS[0] as unknown as { name: string; slots: { x: number }[] };
    expect(() => {
      formation.name = "x";
    }).toThrow(TypeError);
    expect(() => formation.slots.push({ x: 1 })).toThrow(TypeError);
    expect(() => {
      (formation.slots[0] as { x: number }).x = 0;
    }).toThrow(TypeError);
    expect(FORMATIONS[0]?.name).toBe("3-2-1");
  });
});

describe("findFormation", () => {
  it("finds a catalog entry by id for its player count", () => {
    expect(findFormation("f7-2-3-1", 7)).toBe(formationsFor(7)[1]);
  });

  it("is undefined for an unknown id or a formation of another player count", () => {
    expect(findFormation("nope", 7)).toBeUndefined();
    expect(findFormation("f8-3-3-1", 7)).toBeUndefined();
    expect(findFormation("f7-3-2-1", 99)).toBeUndefined();
  });
});
