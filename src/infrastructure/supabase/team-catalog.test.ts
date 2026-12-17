import { describe, expect, it } from "vitest";

import { FORMAT_PRESETS } from "@/domain/team";
import { createTeamCatalog, type TeamCatalogClient } from "@/infrastructure/supabase/team-catalog";

type Result = { data: unknown; error: unknown };

function client(options: { list?: Result; one?: Result; created?: Result }) {
  const log: unknown[][] = [];
  const fake = {
    from(table: string) {
      log.push(["from", table]);
      return {
        select: (columns: string) => {
          log.push(["select", columns]);
          return Object.assign(Promise.resolve(options.list ?? { data: [], error: null }), {
            eq: (column: string, value: string) => {
              log.push(["eq", column, value]);
              return { maybeSingle: async () => options.one ?? { data: null, error: null } };
            },
          });
        },
      };
    },
    rpc: async (fn: string, args: unknown) => {
      log.push(["rpc", fn, args]);
      return options.created ?? { data: null, error: null };
    },
  } as unknown as TeamCatalogClient;
  return { fake, log };
}

const row = (id: string, name: string, format: unknown = FORMAT_PRESETS.F7) => ({ id, name, format });

describe("createTeamCatalog", () => {
  it("lists every readable team as validated summaries", async () => {
    const { fake, log } = client({ list: { data: [row("t1", "Benjamín A"), row("t2", "Alevín", FORMAT_PRESETS.F8)], error: null } });

    const teams = await createTeamCatalog(fake).listAll();

    expect(teams).toEqual([
      { id: "t1", name: "Benjamín A", format: FORMAT_PRESETS.F7 },
      { id: "t2", name: "Alevín", format: FORMAT_PRESETS.F8 },
    ]);
    expect(log).toEqual([["from", "teams"], ["select", "id,name,format"]]);
  });

  it("throws on a read error and on a malformed row", async () => {
    await expect(createTeamCatalog(client({ list: { data: null, error: { code: "42501" } } }).fake).listAll()).rejects.toThrow(
      "Could not load teams",
    );
    await expect(
      createTeamCatalog(client({ list: { data: [{ id: "t1", name: "", format: {} }], error: null } }).fake).listAll(),
    ).rejects.toThrow("Malformed team row");
  });

  it("finds one team by id, or null", async () => {
    const found = client({ one: { data: row("t1", "Benjamín A"), error: null } });
    expect(await createTeamCatalog(found.fake).find("t1")).toEqual({ id: "t1", name: "Benjamín A", format: FORMAT_PRESETS.F7 });
    expect(found.log).toContainEqual(["eq", "id", "t1"]);

    expect(await createTeamCatalog(client({}).fake).find("nope")).toBeNull();
    await expect(createTeamCatalog(client({ one: { data: null, error: { code: "x" } } }).fake).find("t1")).rejects.toThrow(
      "Could not load the team",
    );
  });

  it("creates the team and its first kit through one RPC under the caller's session", async () => {
    const { fake, log } = client({ created: { data: row("t9", "Nuevo", FORMAT_PRESETS.F11), error: null } });

    const team = await createTeamCatalog(fake).create({ name: "Nuevo", format: FORMAT_PRESETS.F11, kitName: "Home" });

    expect(team).toEqual({ id: "t9", name: "Nuevo", format: FORMAT_PRESETS.F11 });
    expect(log).toContainEqual(["rpc", "create_team", { p_name: "Nuevo", p_format: FORMAT_PRESETS.F11, p_kit_name: "Home" }]);
  });

  it("throws when RLS or the database refuses the creation, and on a malformed answer", async () => {
    const refused = client({ created: { data: null, error: { code: "42501" } } });
    await expect(createTeamCatalog(refused.fake).create({ name: "Nuevo", format: FORMAT_PRESETS.F7, kitName: "Home" })).rejects.toThrow(
      "Could not create the team",
    );
    const malformed = client({ created: { data: { id: "t9" }, error: null } });
    await expect(createTeamCatalog(malformed.fake).create({ name: "Nuevo", format: FORMAT_PRESETS.F7, kitName: "Home" })).rejects.toThrow(
      "Malformed team row",
    );
  });

  describe("createWithSource", () => {
    const input = {
      name: "Nuevo",
      format: FORMAT_PRESETS.F7,
      kitName: "Home",
      source: { calendarUrl: "https://example.test/c", teamUrl: "https://example.test/t" },
    };

    it("creates team, kit and source through one RPC under the caller's session", async () => {
      const { fake, log } = client({ created: { data: row("t9", "Nuevo"), error: null } });

      const team = await createTeamCatalog(fake).createWithSource(input);

      expect(team).toEqual({ id: "t9", name: "Nuevo", format: FORMAT_PRESETS.F7 });
      expect(log).toContainEqual([
        "rpc",
        "create_team_with_source",
        {
          p_name: "Nuevo",
          p_format: FORMAT_PRESETS.F7,
          p_kit_name: "Home",
          p_calendar_url: "https://example.test/c",
          p_team_url: "https://example.test/t",
        },
      ]);
    });

    it("maps a refusal and a malformed answer like the plain creation", async () => {
      const refused = client({ created: { data: null, error: { code: "42501" } } });
      await expect(createTeamCatalog(refused.fake).createWithSource(input)).rejects.toThrow("Could not create the team");
      const malformed = client({ created: { data: { id: "t9" }, error: null } });
      await expect(createTeamCatalog(malformed.fake).createWithSource(input)).rejects.toThrow("Malformed team row");
    });
  });
});
