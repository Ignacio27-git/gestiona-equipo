import { describe, expect, it } from "vitest";
import { getFormatPreset } from "./presets";
import { resolveMatchFormat } from "./resolve-match-format";
import { changeTeamFormat, createTeam, renameTeam, TEAM_NAME_MAX_LENGTH, type Team } from "./team";
import type { FieldError } from "@/domain/shared/field-error";
import type { MatchFormat } from "./match-format";

const f7 = getFormatPreset("F7");
const f8 = getFormatPreset("F8");

function teamOf(result: ReturnType<typeof createTeam>): Team {
  if (!result.ok) throw new Error(`expected ok, got ${JSON.stringify(result.error)}`);
  return result.value;
}

function errorsOf(result: ReturnType<typeof createTeam>): readonly FieldError[] {
  if (result.ok) throw new Error("expected failure");
  return result.error;
}

describe("createTeam", () => {
  it("creates a team with a trimmed name and the F7 format values", () => {
    const team = teamOf(createTeam({ id: "t1", name: " Benjamín A ", format: f7 }));
    expect(team).toEqual({ id: "t1", name: "Benjamín A", format: f7 });
  });

  it.each(["", "   "])("rejects name %j as required", (name) => {
    expect(errorsOf(createTeam({ id: "t1", name, format: f7 }))).toEqual([{ field: "name", code: "required" }]);
  });

  it.each(["", "  "])("rejects id %j as required", (id) => {
    expect(errorsOf(createTeam({ id, name: "A", format: f7 }))).toEqual([{ field: "id", code: "required" }]);
  });

  it("rejects a non-string name as required", () => {
    const input = { id: "t1", name: 5, format: f7 } as unknown as Parameters<typeof createTeam>[0];
    expect(errorsOf(createTeam(input))).toEqual([{ field: "name", code: "required" }]);
  });

  it("exposes the name limit as 60", () => {
    expect(TEAM_NAME_MAX_LENGTH).toBe(60);
  });

  it("accepts a 60 character name, including a padded one that is 60 after trim", () => {
    const name = "a".repeat(60);
    expect(teamOf(createTeam({ id: "t1", name, format: f7 })).name).toBe(name);
    expect(teamOf(createTeam({ id: "t1", name: `  ${name}  `, format: f7 })).name).toBe(name);
  });

  it("rejects a 61 character name as out-of-range with min 1 and max 60", () => {
    expect(errorsOf(createTeam({ id: "t1", name: "a".repeat(61), format: f7 }))).toEqual([
      { field: "name", code: "out-of-range", min: 1, max: 60 },
    ]);
  });

  it("reports the format field errors with their own paths", () => {
    const format = { ...f7, periods: 9 } as MatchFormat;
    expect(errorsOf(createTeam({ id: "t1", name: "A", format }))).toEqual([
      { field: "periods", code: "out-of-range", min: 1, max: 4 },
    ]);
  });

  it.each([undefined, null, "F7", 7])("rejects format %j as required with no default applied", (format) => {
    const input = { id: "t1", name: "A", format } as unknown as Parameters<typeof createTeam>[0];
    expect(createTeam(input)).toEqual({ ok: false, error: [{ field: "format", code: "required" }] });
  });

  it("aggregates name and format errors in one failure", () => {
    const format = { ...f7, periods: 0 } as MatchFormat;
    expect(errorsOf(createTeam({ id: "t1", name: " ", format })).map((e) => e.field)).toEqual(["name", "periods"]);
  });

  it("aggregates id, name and format errors in that order", () => {
    const format = { ...f7, periods: 0 } as MatchFormat;
    expect(errorsOf(createTeam({ id: "", name: "", format })).map((e) => e.field)).toEqual(["id", "name", "periods"]);
  });

  it("does not alias the input format and is deterministic", () => {
    const first = teamOf(createTeam({ id: "t1", name: "A", format: f7 }));
    const second = teamOf(createTeam({ id: "t1", name: "A", format: f7 }));
    expect(first).toEqual(second);
    expect(first.format).not.toBe(f7);
    expect(first.format.substitutions).not.toBe(f7.substitutions);
  });
});

describe("renameTeam", () => {
  const team = teamOf(createTeam({ id: "t1", name: "Old", format: f7 }));

  it("returns a new team with the trimmed name and the same id; the input keeps its name", () => {
    const renamed = teamOf(renameTeam(team, " X "));
    expect(renamed).toEqual({ id: "t1", name: "X", format: f7 });
    expect(renamed).not.toBe(team);
    expect(team.name).toBe("Old");
  });

  it("rejects an empty name as required and leaves the team unchanged", () => {
    expect(errorsOf(renameTeam(team, ""))).toEqual([{ field: "name", code: "required" }]);
    expect(team.name).toBe("Old");
  });

  it("rejects a 61 character name as out-of-range", () => {
    expect(errorsOf(renameTeam(team, "a".repeat(61)))).toEqual([
      { field: "name", code: "out-of-range", min: 1, max: 60 },
    ]);
  });

  it("works on a frozen team without mutating it", () => {
    const frozen = Object.freeze({ ...team });
    expect(teamOf(renameTeam(frozen, "New")).name).toBe("New");
  });
});

describe("changeTeamFormat", () => {
  const team = teamOf(createTeam({ id: "t1", name: "A", format: f7 }));

  it("returns a new team with the F8 values; the input keeps F7", () => {
    const changed = teamOf(changeTeamFormat(team, f8));
    expect(changed).toEqual({ id: "t1", name: "A", format: f8 });
    expect(team.format).toEqual(f7);
  });

  it("rejects limited max 0 as out-of-range and leaves the team unchanged", () => {
    const format: MatchFormat = {
      ...f7,
      substitutions: { reentry: true, maxSubstitutions: { kind: "limited", max: 0 } },
    };
    expect(errorsOf(changeTeamFormat(team, format))).toEqual([
      { field: "substitutions.maxSubstitutions", code: "out-of-range", min: 1 },
    ]);
    expect(team.format).toEqual(f7);
  });

  it("rejects a missing format as required", () => {
    expect(errorsOf(changeTeamFormat(team, undefined as unknown as MatchFormat))).toEqual([
      { field: "format", code: "required" },
    ]);
  });

  it("never alters a previously resolved snapshot", () => {
    const snapshot = resolveMatchFormat(team.format);
    if (!snapshot.ok) throw new Error("expected ok");
    const before = structuredClone(snapshot.value);
    teamOf(changeTeamFormat(team, f8));
    expect(snapshot.value).toEqual(before);
    expect(snapshot.value.playersOnField).toBe(7);
  });

  it("is deterministic for the same inputs", () => {
    expect(changeTeamFormat(team, f8)).toEqual(changeTeamFormat(team, f8));
  });
});
