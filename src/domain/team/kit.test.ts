import { describe, expect, it } from "vitest";
import type { FieldError } from "@/domain/shared/field-error";
import type { Result } from "@/domain/shared/result";
import { addKit, archiveKit, renameKit, validateKits, type Kit } from "./kit";
import { getFormatPreset } from "./presets";
import type { Team } from "./team";

function teamWith(kits: readonly Kit[]): Team {
  return { id: "t1", name: "A", format: getFormatPreset("F7"), kits };
}

function valueOf<T>(result: Result<T, FieldError[]>): T {
  if (!result.ok) throw new Error(`expected ok, got ${JSON.stringify(result.error)}`);
  return result.value;
}

function errorsOf<T>(result: Result<T, FieldError[]>): readonly FieldError[] {
  if (result.ok) throw new Error("expected failure");
  return result.error;
}

const home: Kit = { id: "home", name: "Home" };
const away: Kit = { id: "away", name: "Away" };

describe("validateKits", () => {
  it("accepts valid kits, trims ids and names and keeps the order", () => {
    const kits = [
      { id: " home ", name: " Home " },
      { id: "away", name: "Away" },
    ];
    expect(valueOf(validateKits(kits))).toEqual([home, away]);
  });

  it("returns fresh kit objects, not the input ones", () => {
    const input = [{ id: "home", name: "Home" }];
    const result = valueOf(validateKits(input));
    expect(result[0]).toEqual(input[0]);
    expect(result[0]).not.toBe(input[0]);
  });

  it.each([[[]], [undefined], [null], ["home"], [{ id: "home", name: "Home" }]])(
    "rejects %j as kits required",
    (kits) => {
      expect(errorsOf(validateKits(kits))).toEqual([{ field: "kits", code: "required" }]);
    },
  );

  it("rejects duplicate ids compared after trim, reporting the later kit index", () => {
    const kits = [
      { id: "home", name: "Home" },
      { id: " home ", name: "Other" },
    ];
    expect(errorsOf(validateKits(kits))).toEqual([{ field: "kits.id", code: "duplicate", index: 1 }]);
  });

  it("rejects duplicate names case-insensitively after trim, reporting the later kit index", () => {
    const kits = [
      { id: "home", name: "Home" },
      { id: "away", name: " home " },
    ];
    expect(errorsOf(validateKits(kits))).toEqual([{ field: "kits.name", code: "duplicate", index: 1 }]);
  });

  it("aggregates required id and out-of-range name across kits with their index", () => {
    const kits = [
      { id: "", name: "Home" },
      { id: "away", name: "a".repeat(61) },
    ];
    expect(errorsOf(validateKits(kits))).toEqual([
      { field: "kits.id", code: "required", index: 0 },
      { field: "kits.name", code: "out-of-range", min: 1, max: 60, index: 1 },
    ]);
  });

  it("reports a non-object entry as required id and name", () => {
    expect(errorsOf(validateKits([null]))).toEqual([
      { field: "kits.id", code: "required", index: 0 },
      { field: "kits.name", code: "required", index: 0 },
    ]);
  });

  it("accepts 12 kits with distinct ids and names", () => {
    const kits = Array.from({ length: 12 }, (_, i) => ({ id: `k${i}`, name: `Kit ${i}` }));
    expect(valueOf(validateKits(kits))).toHaveLength(12);
  });
});

describe("addKit", () => {
  it("returns a new team with the kit appended; the original keeps one kit", () => {
    const team = teamWith([home]);
    const added = valueOf(addKit(team, { id: " away ", name: " Away " }));
    expect(added.kits).toEqual([home, away]);
    expect(team.kits).toEqual([home]);
  });

  it("rejects a duplicate id and leaves the team unchanged", () => {
    const team = teamWith([home]);
    expect(errorsOf(addKit(team, { id: " home ", name: "Other" }))).toEqual([
      { field: "kits.id", code: "duplicate", kitId: "home" },
    ]);
    expect(team.kits).toEqual([home]);
  });

  it("rejects a duplicate name regardless of case", () => {
    expect(errorsOf(addKit(teamWith([home]), { id: "away", name: "HOME" }))).toEqual([
      { field: "kits.name", code: "duplicate", kitId: "away" },
    ]);
  });

  it("rejects an invalid kit, aggregating its errors", () => {
    expect(errorsOf(addKit(teamWith([home]), { id: " ", name: "a".repeat(61) }))).toEqual([
      { field: "kits.id", code: "required" },
      { field: "kits.name", code: "out-of-range", min: 1, max: 60 },
    ]);
  });

  it("works on a frozen team", () => {
    const team = Object.freeze(teamWith(Object.freeze([Object.freeze({ ...home })])));
    expect(valueOf(addKit(team, away)).kits).toHaveLength(2);
  });
});

describe("renameKit", () => {
  const team = teamWith([home, away]);

  it("trims the name, keeps the id and leaves the original team unchanged", () => {
    const renamed = valueOf(renameKit(team, "home", "  Primary "));
    expect(renamed.kits).toEqual([{ id: "home", name: "Primary" }, away]);
    expect(team.kits[0]).toEqual(home);
  });

  it("allows renaming a kit to its own name with a different case", () => {
    expect(valueOf(renameKit(team, "home", "HOME")).kits[0]).toEqual({ id: "home", name: "HOME" });
  });

  it("rejects the name of another kit, case-insensitively", () => {
    expect(errorsOf(renameKit(team, "home", " away "))).toEqual([
      { field: "kits.name", code: "duplicate", kitId: "home" },
    ]);
  });

  it.each([
    ["", { field: "kits.name", code: "required", kitId: "home" }],
    ["a".repeat(61), { field: "kits.name", code: "out-of-range", min: 1, max: 60, kitId: "home" }],
  ])("rejects name %j", (name, expected) => {
    expect(errorsOf(renameKit(team, "home", name))).toEqual([expected]);
  });

  it("rejects an unknown kit id", () => {
    expect(errorsOf(renameKit(team, "x", "Name"))).toEqual([{ field: "kitId", code: "unknown-kit", kitId: "x" }]);
  });
});

describe("archiveKit", () => {
  it("returns a new team whose active kits no longer include it; the original is unchanged", () => {
    const team = teamWith([home, away]);
    expect(valueOf(archiveKit(team, "away")).kits).toEqual([home]);
    expect(team.kits).toEqual([home, away]);
  });

  it("rejects an unknown kit id", () => {
    expect(errorsOf(archiveKit(teamWith([home]), "x"))).toEqual([{ field: "kitId", code: "unknown-kit", kitId: "x" }]);
  });

  it("rejects archiving the last active kit as out-of-range min 1 and leaves the team unchanged", () => {
    const team = teamWith([home]);
    expect(errorsOf(archiveKit(team, "home"))).toEqual([{ field: "kits", code: "out-of-range", min: 1 }]);
    expect(team.kits).toEqual([home]);
  });
});
