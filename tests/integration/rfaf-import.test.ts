// @vitest-environment node
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import type { Viewer } from "@/application/access/viewer";
import { importTeamFromSource, type TeamImportDeps } from "@/application/importer/team-import";
import { createRfafImporter } from "@/composition/rfaf";
import { FORMAT_PRESETS } from "@/domain/team";
import { createFixtureFetch, rfafSourceValidator } from "@/infrastructure/rfaf";
import { createTeamCatalog, type TeamCatalogClient } from "@/infrastructure/supabase/team-catalog";
import { createTeamImportStore } from "@/infrastructure/supabase/team-import-store";
import { createTeamSourceStore } from "@/infrastructure/supabase/team-source-store";

import { admin, cleanup, createClubAdmin, createCoach, createTeamWithoutMembers } from "./support";

// The fixture team: 11 players and 24 dated fixtures (rounds 1..24 minus rest rounds), all in the past or
// future of the real clock alike. No request ever leaves the machine: the transport is the offline fixture.
const PLAYERS = 11;
const MATCHES = 24;
const LINKS = {
  calendarUrl:
    "https://www.rfaf.es/pnfg/NPcd/NFG_VisCalendario_Vis?cod_primaria=1000120&codtemporada=22&codcompeticion=48466362&codgrupo=48466366&CodJornada=9",
  teamUrl: "https://www.rfaf.es/pnfg/NPcd/NFG_VisEquipos?cod_primaria=1000119&Codigo_Equipo=45111796",
};
const OTHER_LINKS = {
  calendarUrl: LINKS.calendarUrl.replace("CodJornada=9", "CodJornada=3"),
  teamUrl: LINKS.teamUrl.replace("45111796", "45111797"),
};

const fixtureBytes = (name: string) => new Uint8Array(readFileSync(join("src/infrastructure/rfaf/__fixtures__", name)));

let adminSession: Awaited<ReturnType<typeof createClubAdmin>>;
let requested: string[] = [];

/** The real use case, stores and RPC against the local stack; only the RFAF transport is the offline fixture. */
function deps(client: Awaited<ReturnType<typeof createClubAdmin>>["client"]): TeamImportDeps {
  const fixtureFetch = createFixtureFetch(fixtureBytes);
  let clock = 0;
  return {
    validator: rfafSourceValidator,
    importer: createRfafImporter({
      fetch: async (url, init) => {
        requested.push(url);
        return fixtureFetch(url, init);
      },
      sleep: async (ms) => {
        clock += ms;
      },
      now: () => clock,
      contact: () => "club@example.test",
      log: () => undefined,
    }),
    teams: createTeamCatalog(client as unknown as TeamCatalogClient),
    sources: createTeamSourceStore(client),
    imports: createTeamImportStore(client),
  };
}

const viewer = (isClubAdmin: boolean, userId: string): Viewer => ({ userId, isClubAdmin });

async function rows(table: string, teamId: string) {
  const result = await admin.from(table).select("*").eq("team_id", teamId);
  if (result.error) throw new Error(result.error.message);
  return result.data as Record<string, unknown>[];
}

beforeAll(async () => {
  adminSession = await createClubAdmin("importer-admin");
});
afterAll(cleanup);

describe("RFAF import against the local stack", () => {
  it("imports the fixture team once with the stored links, with names only and no shirt numbers (RI-3, RI-9, RI-10)", async () => {
    const teamId = await createTeamWithoutMembers("stored");
    await admin.from("team_sources").insert({ team_id: teamId, calendar_url: LINKS.calendarUrl, team_url: LINKS.teamUrl });
    requested = [];

    const result = await importTeamFromSource(deps(adminSession.client), viewer(true, adminSession.userId), { teamId });

    expect(result).toEqual({
      ok: true,
      value: { playersAdded: PLAYERS, playersLinked: 0, playersSkipped: 0, matchesAdded: MATCHES, matchesLinked: 0, matchesSkipped: 0, fixturesWithoutDate: 0, linksAlreadyRegistered: false },
    });
    expect(requested.length).toBeGreaterThan(0);

    const players = (await rows("players", teamId)).sort((a, b) => Number(a.sort_order) - Number(b.sort_order));
    expect(players.map((p) => p.sort_order)).toEqual(Array.from({ length: PLAYERS }, (_, i) => i));
    expect(players[0]).toMatchObject({ name: "Player 01", position: null, archived_at: null });
    expect(Object.keys(players[0]!).sort()).toEqual(
      ["archived_at", "created_at", "id", "name", "position", "sort_order", "source_ref", "team_id", "updated_at"],
    );
    expect(await rows("player_kit_numbers", teamId)).toHaveLength(0);

    const matches = await rows("matches", teamId);
    expect(matches).toHaveLength(MATCHES);
    for (const match of matches) {
      expect(match).toMatchObject({ kit_id: null, competition: null, kickoff_at: null, archived_at: null, format: FORMAT_PRESETS.F7 });
    }
    const first = matches.find((m) => m.match_date === "2026-10-04");
    expect(first).toMatchObject({ opponent: "CLUB DE FÚTBOL IMPERIO DE ALBOLOTE", is_home: true, round: 1 });

    const sources = await rows("team_sources", teamId);
    expect(sources).toEqual([expect.objectContaining({ calendar_url: LINKS.calendarUrl, team_url: LINKS.teamUrl })]);
  });

  it("a second run inserts nothing and skips what the first added (RI-4), and reading afterwards asks the RFAF nothing (RI-12)", async () => {
    const teamId = await createTeamWithoutMembers("rerun");
    await admin.from("team_sources").insert({ team_id: teamId, calendar_url: LINKS.calendarUrl, team_url: LINKS.teamUrl });
    const importDeps = deps(adminSession.client);
    await importTeamFromSource(importDeps, viewer(true, adminSession.userId), { teamId });
    requested = [];

    const again = await importTeamFromSource(importDeps, viewer(true, adminSession.userId), { teamId });
    const afterImport = requested.length;
    await adminSession.client.from("players").select("id").eq("team_id", teamId);
    await adminSession.client.from("matches").select("id").eq("team_id", teamId);

    expect(again).toEqual({
      ok: true,
      value: { playersAdded: 0, playersLinked: 0, playersSkipped: PLAYERS, matchesAdded: 0, matchesLinked: 0, matchesSkipped: MATCHES, fixturesWithoutDate: 0, linksAlreadyRegistered: false },
    });
    expect(await rows("players", teamId)).toHaveLength(PLAYERS);
    expect(await rows("matches", teamId)).toHaveLength(MATCHES);
    expect(requested).toHaveLength(afterImport);
  });

  it("links an unlinked manual row and skips an archived one, never touching anything else (RI-3)", async () => {
    const teamId = await createTeamWithoutMembers("manual");
    await admin.from("team_sources").insert({ team_id: teamId, calendar_url: LINKS.calendarUrl, team_url: LINKS.teamUrl });
    await admin.from("players").insert([
      { team_id: teamId, name: "  PLAYER   01 ", sort_order: 0 },
      { team_id: teamId, name: "Player 02", sort_order: 1, archived_at: new Date().toISOString() },
    ]);
    await admin.from("matches").insert({
      team_id: teamId,
      opponent: "club de futbol imperio de albolote",
      is_home: true,
      match_date: "2026-10-04",
      competition: "Liga manual",
      format: FORMAT_PRESETS.F8,
    });

    const result = await importTeamFromSource(deps(adminSession.client), viewer(true, adminSession.userId), { teamId });

    expect(result).toEqual({
      ok: true,
      value: { playersAdded: PLAYERS - 2, playersLinked: 1, playersSkipped: 1, matchesAdded: MATCHES - 1, matchesLinked: 1, matchesSkipped: 0, fixturesWithoutDate: 0, linksAlreadyRegistered: false },
    });
    const players = await rows("players", teamId);
    expect(players).toHaveLength(PLAYERS);
    expect(players.find((p) => p.sort_order === 0)).toMatchObject({ name: "  PLAYER   01 ", source_ref: "p:player 01" });
    expect(players.find((p) => p.sort_order === 1)).toMatchObject({ source_ref: null });
    expect(players.find((p) => p.sort_order === 1)?.archived_at).not.toBeNull();
    const manual = (await rows("matches", teamId)).filter((m) => m.match_date === "2026-10-04");
    expect(manual).toHaveLength(1);
    expect(manual[0]).toMatchObject({ competition: "Liga manual", format: FORMAT_PRESETS.F8, source_ref: "m:1:h:club de futbol imperio de albolote" });
  });

  it("a legacy team saves the posted links only after a successful fetch, and stored links win afterwards (RO-1)", async () => {
    const teamId = await createTeamWithoutMembers("legacy");
    const importDeps = deps(adminSession.client);
    requested = [];

    const rejected = await importTeamFromSource(importDeps, viewer(true, adminSession.userId), {
      teamId,
      calendarUrl: "https://evil.example/c",
      teamUrl: "https://evil.example/t",
    });
    expect(rejected.ok).toBe(false);
    expect(requested).toHaveLength(0);
    expect(await rows("team_sources", teamId)).toHaveLength(0);

    const done = await importTeamFromSource(importDeps, viewer(true, adminSession.userId), { teamId, ...LINKS });
    expect(done.ok).toBe(true);
    expect(await rows("team_sources", teamId)).toEqual([expect.objectContaining({ team_url: LINKS.teamUrl })]);

    requested = [];
    await importTeamFromSource(importDeps, viewer(true, adminSession.userId), { teamId, ...OTHER_LINKS });
    expect(requested.every((url) => !url.includes("45111797") && !url.includes("CodJornada=3"))).toBe(true);
    expect(await rows("team_sources", teamId)).toEqual([expect.objectContaining({ team_url: LINKS.teamUrl })]);
  });

  it("denies a coach at the database even when the use case is bypassed, with zero writes (RI-1)", async () => {
    const coach = await createCoach("importer-coach");

    const direct = await coach.client.rpc("import_team_from_source", {
      p_team_id: coach.teamId,
      p_players: [{ name: "Intruder" }],
      p_matches: [],
    });

    expect(direct.error?.code).toBe("42501");
    expect(await rows("players", coach.teamId)).toHaveLength(0);
    const refused = await importTeamFromSource(deps(coach.client), viewer(false, coach.userId), { teamId: coach.teamId });
    expect(refused).toEqual({ ok: false, error: { kind: "forbidden" } });
  });

  it("an admin still cannot update or delete a source (RI-14)", async () => {
    const teamId = await createTeamWithoutMembers("immutable");
    await admin.from("team_sources").insert({ team_id: teamId, calendar_url: LINKS.calendarUrl, team_url: LINKS.teamUrl });

    const updated = await adminSession.client.from("team_sources").update({ team_url: "https://www.rfaf.es/x" }).eq("team_id", teamId);
    const deleting = adminSession.client as unknown as {
      from(table: string): { delete(): { eq(column: string, value: string): PromiseLike<{ error: { code?: string } | null }> } };
    };
    const deleted = await deleting.from("team_sources").delete().eq("team_id", teamId);

    expect(updated.error?.code).toBe("42501");
    expect(deleted.error?.code).toBe("42501");
    expect(await rows("team_sources", teamId)).toEqual([expect.objectContaining({ team_url: LINKS.teamUrl })]);
  });
});
