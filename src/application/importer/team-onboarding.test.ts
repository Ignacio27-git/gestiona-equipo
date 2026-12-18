import { afterEach, describe, expect, it, vi } from "vitest";

import type { Viewer } from "@/application/access/viewer";
import { err, ok } from "@/domain/shared/result";
import { getFormatPreset } from "@/domain/team";
import { createInMemoryAdmin } from "@/infrastructure/memory/in-memory-admin";

import {
  ImporterError,
  type ImportedFixture,
  type SourceRef,
  type TeamImporter,
  type TeamImportSource,
  type TeamSourceField,
  type TeamSourceValidator,
} from "./team-importer";
import { createTeamFromSource, previewTeamImport } from "./team-onboarding";

const ADMIN: Viewer = { userId: "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa", isClubAdmin: true };
const COACH: Viewer = { userId: "11111111-1111-1111-1111-111111111111", isClubAdmin: false };

const GOOD: TeamImportSource = { calendarUrl: "https://good.test/calendar", teamUrl: "https://good.test/team" };

// The neutral validator fake: a link is good when it starts with https://good.test/.
function fakeValidator() {
  const check = vi.fn((source: TeamImportSource) => {
    const fields: TeamSourceField[] = [];
    if (!source.calendarUrl.startsWith("https://good.test/")) fields.push("calendarUrl");
    if (!source.teamUrl.startsWith("https://good.test/")) fields.push("teamUrl");
    return fields.length > 0 ? err(fields) : ok({ calendarUrl: source.calendarUrl.trim(), teamUrl: source.teamUrl.trim() });
  });
  return { check } satisfies TeamSourceValidator;
}

const FIXTURES: ImportedFixture[] = [
  { round: 1, date: "2026-10-04", time: "10:00", opponent: "Rival CF", isHome: true },
  { round: 2, date: null, time: null, opponent: "Otro CD", isHome: false },
];

function fakeImporter(behavior?: () => Promise<never>) {
  const importTeam = vi.fn<TeamImporter["importTeam"]>(async () => {
    if (behavior) return behavior();
    return {
      squad: {
        teamRef: "ref-1" as SourceRef,
        teamName: "Benjamín Fixture",
        players: [
          { name: "Lucía Ejemplo", shirtNumber: 7 },
          { name: "Marta Ejemplo", shirtNumber: null },
        ],
      },
      fixtures: FIXTURES,
    };
  });
  return { importTeam };
}

function setup(behavior?: () => Promise<never>) {
  const validator = fakeValidator();
  const importer = fakeImporter(behavior);
  const admin = createInMemoryAdmin();
  return { validator, importer, admin, previewDeps: { validator, importer }, createDeps: { validator, teams: admin.teams } };
}

afterEach(() => vi.restoreAllMocks());

describe("previewTeamImport", () => {
  it("refuses a coach and a missing session before the validator or the importer run (S-RTO-1)", async () => {
    const { previewDeps, validator, importer } = setup();

    expect(await previewTeamImport(previewDeps, COACH, GOOD)).toEqual({ ok: false, error: { kind: "forbidden" } });
    expect(await previewTeamImport(previewDeps, null, GOOD)).toEqual({ ok: false, error: { kind: "unauthenticated" } });
    expect(validator.check).not.toHaveBeenCalled();
    expect(importer.importTeam).not.toHaveBeenCalled();
  });

  it.each([
    ["the team link", { ...GOOD, teamUrl: "https://evil.test/team" }, ["teamUrl"]],
    ["the calendar link", { ...GOOD, calendarUrl: "http://good.test/calendar" }, ["calendarUrl"]],
    ["both links", { calendarUrl: "nope", teamUrl: "nope" }, ["calendarUrl", "teamUrl"]],
    ["non-text values", { calendarUrl: 12, teamUrl: null }, ["calendarUrl", "teamUrl"]],
  ])("rejects an invalid %s with field errors and no import (S-RTO-3, S-RTO-4)", async (_name, input, fields) => {
    const { previewDeps, importer } = setup();

    const result = await previewTeamImport(previewDeps, ADMIN, input);

    expect(result).toEqual({
      ok: false,
      error: { kind: "invalid", issues: fields.map((field) => ({ field, code: "invalid" })) },
    });
    expect(importer.importTeam).not.toHaveBeenCalled();
  });

  it("imports exactly once for a valid pair and returns only the preview data, without the team reference (S-RTO-6)", async () => {
    const { previewDeps, importer } = setup();

    const result = await previewTeamImport(previewDeps, ADMIN, { calendarUrl: ` ${GOOD.calendarUrl} `, teamUrl: GOOD.teamUrl });

    expect(importer.importTeam).toHaveBeenCalledTimes(1);
    expect(importer.importTeam).toHaveBeenCalledWith(GOOD);
    expect(result).toEqual({
      ok: true,
      value: {
        teamName: "Benjamín Fixture",
        players: [{ name: "Lucía Ejemplo" }, { name: "Marta Ejemplo" }],
        fixtures: FIXTURES,
      },
    });
    expect(JSON.stringify(result)).not.toContain("ref-1");
    expect(JSON.stringify(result)).not.toContain("shirtNumber");
  });

  it.each(["blocked", "limit-exceeded", "misconfigured", "unavailable", "unexpected-page"] as const)(
    "turns an importer %s failure into an import failure carrying only the reason (S-RTO-15)",
    async (reason) => {
      const { previewDeps } = setup(async () => {
        throw new ImporterError(reason, "raw upstream detail 1234");
      });

      const result = await previewTeamImport(previewDeps, ADMIN, GOOD);

      expect(result).toEqual({ ok: false, error: { kind: "import", reason } });
      expect(JSON.stringify(result)).not.toContain("raw upstream detail");
    },
  );

  it("maps an unknown importer reason to unavailable (S-RTO-16)", async () => {
    const { previewDeps } = setup(async () => {
      throw new ImporterError("brand-new" as never, "x");
    });

    expect(await previewTeamImport(previewDeps, ADMIN, GOOD)).toEqual({
      ok: false,
      error: { kind: "import", reason: "unavailable" },
    });
  });

  it("maps any other thrown error to the generic unavailable failure and drops its text", async () => {
    const { previewDeps } = setup(async () => {
      throw new Error("secret stack detail");
    });

    const result = await previewTeamImport(previewDeps, ADMIN, GOOD);

    expect(result).toEqual({ ok: false, error: { kind: "unavailable" } });
    expect(JSON.stringify(result)).not.toContain("secret");
  });

  it("never logs player names and has no persistence port (S-RTO-19)", async () => {
    const spies = (["log", "info", "warn", "error", "debug"] as const).map((method) =>
      vi.spyOn(console, method).mockImplementation(() => undefined),
    );
    const { previewDeps } = setup();

    await previewTeamImport(previewDeps, ADMIN, GOOD);

    for (const spy of spies) expect(spy).not.toHaveBeenCalled();
    expect(Object.keys(previewDeps).sort()).toEqual(["importer", "validator"]);
  });
});

describe("createTeamFromSource", () => {
  const form = { name: "Benjamín A", preset: "F7", kitName: "Local", ...GOOD };

  it("refuses a coach and a missing session without touching a port", async () => {
    const { createDeps, validator, admin } = setup();

    expect(await createTeamFromSource(createDeps, COACH, form)).toEqual({ ok: false, error: { kind: "forbidden" } });
    expect(await createTeamFromSource(createDeps, null, form)).toEqual({ ok: false, error: { kind: "unauthenticated" } });
    expect(validator.check).not.toHaveBeenCalled();
    expect(admin.calls()).toBe(0);
  });

  it("creates team, first kit and source through one call and never imports (S-RTO-11)", async () => {
    const { createDeps, importer, admin } = setup();
    const createWithSource = vi.spyOn(admin.teams, "createWithSource");

    const result = await createTeamFromSource(createDeps, ADMIN, { ...form, name: "  Benjamín A  " });

    expect(importer.importTeam).not.toHaveBeenCalled();
    expect(createWithSource).toHaveBeenCalledTimes(1);
    expect(createWithSource).toHaveBeenCalledWith({
      name: "Benjamín A",
      format: getFormatPreset("F7"),
      kitName: "Local",
      source: GOOD,
    });
    expect(result.ok && result.value).toMatchObject({ name: "Benjamín A", format: getFormatPreset("F7") });
    if (result.ok) {
      expect(admin.kitNameOf(result.value.id)).toBe("Local");
      expect(admin.sourceOf(result.value.id)).toEqual(GOOD);
    }
  });

  it("ignores players and fixtures sent by the client (S-RTO-12)", async () => {
    const { createDeps, admin } = setup();
    const createWithSource = vi.spyOn(admin.teams, "createWithSource");

    const result = await createTeamFromSource(createDeps, ADMIN, {
      ...form,
      players: [{ name: "Lucía Ejemplo" }],
      fixtures: FIXTURES,
    } as typeof form);

    expect(result.ok).toBe(true);
    const sent = createWithSource.mock.calls[0]?.[0];
    expect(Object.keys(sent ?? {}).sort()).toEqual(["format", "kitName", "name", "source"]);
    expect(JSON.stringify(sent)).not.toContain("Lucía");
  });

  it("rejects a link that no longer validates with a field error and creates nothing (S-RTO-13)", async () => {
    const { createDeps, admin } = setup();
    const createWithSource = vi.spyOn(admin.teams, "createWithSource");

    const result = await createTeamFromSource(createDeps, ADMIN, { ...form, teamUrl: "https://evil.test/team" });

    expect(result).toEqual({ ok: false, error: { kind: "invalid", issues: [{ field: "teamUrl", code: "invalid" }] } });
    expect(createWithSource).not.toHaveBeenCalled();
    expect(admin.calls()).toBe(0);
  });

  it("returns the same typed errors as manual creation for name, format and kit, plus the link errors", async () => {
    const { createDeps, admin } = setup();

    const result = await createTeamFromSource(createDeps, ADMIN, {
      name: " ",
      preset: "F99",
      kitName: "",
      calendarUrl: "bad",
      teamUrl: GOOD.teamUrl,
    });

    expect(result).toEqual({
      ok: false,
      error: {
        kind: "invalid",
        issues: [
          { field: "name", code: "required" },
          { field: "format", code: "invalid" },
          { field: "kitName", code: "required" },
          { field: "calendarUrl", code: "invalid" },
        ],
      },
    });
    expect(admin.calls()).toBe(0);
  });

  it("an invalid format \"F99\" with valid links gives only the manual-creation format error", async () => {
    const { createDeps, admin } = setup();

    const result = await createTeamFromSource(createDeps, ADMIN, { ...form, preset: "F99" });

    expect(result).toEqual({ ok: false, error: { kind: "invalid", issues: [{ field: "format", code: "invalid" }] } });
    expect(admin.calls()).toBe(0);
  });

  it("drops the text of a storage failure", async () => {
    const { validator } = setup();
    const admin = createInMemoryAdmin({ failWith: new Error("db secret") });

    const result = await createTeamFromSource({ validator, teams: admin.teams }, ADMIN, form);

    expect(result).toEqual({ ok: false, error: { kind: "unavailable" } });
  });
});
