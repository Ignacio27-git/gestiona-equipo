import { describe, expect, it } from "vitest";

import { SourceAlreadyRegistered } from "@/application/importer/source-registration";
import { fakeSupabase, type RecordedCall, type Reply } from "@/infrastructure/supabase/fake-client";
import { createTeamSourceStore } from "@/infrastructure/supabase/team-source-store";

const TEAM = "a1a1a1a1-a1a1-4a1a-8a1a-a1a1a1a1a1a1";
const LINKS = { calendarUrl: "https://www.rfaf.es/cal", teamUrl: "https://www.rfaf.es/team" };

function store(respond: (call: RecordedCall) => Reply) {
  const fake = fakeSupabase(respond);
  return { sources: createTeamSourceStore(fake.client), calls: fake.calls };
}

describe("find", () => {
  it("reads the two links of the team and maps the columns", async () => {
    const { sources, calls } = store(() => ({
      data: { calendar_url: LINKS.calendarUrl, team_url: LINKS.teamUrl },
      error: null,
    }));

    expect(await sources.find(TEAM)).toEqual(LINKS);

    expect(calls[0]?.root).toEqual(["from", "team_sources"]);
    expect(calls[0]?.steps).toContainEqual(["select", "calendar_url,team_url"]);
    expect(calls[0]?.steps).toContainEqual(["eq", "team_id", TEAM]);
  });

  it("returns null when the team has no row, and throws on a read error or a malformed row", async () => {
    expect(await store(() => ({ data: null, error: null })).sources.find(TEAM)).toBeNull();
    await expect(store(() => ({ data: null, error: { code: "42501" } })).sources.find(TEAM)).rejects.toThrow(
      "Could not load the source links",
    );
    await expect(store(() => ({ data: { calendar_url: 1, team_url: null }, error: null })).sources.find(TEAM)).rejects.toThrow(
      "Malformed source row",
    );
  });
});

describe("add", () => {
  it("is a plain INSERT of the two links under the team: never an update, upsert or delete (RI-14)", async () => {
    const { sources, calls } = store(() => ({ data: null, error: null }));

    await sources.add(TEAM, LINKS);

    expect(calls).toHaveLength(1);
    expect(calls[0]?.root).toEqual(["from", "team_sources"]);
    expect(calls[0]?.steps).toEqual([["insert", { team_id: TEAM, calendar_url: LINKS.calendarUrl, team_url: LINKS.teamUrl }]]);
  });

  it("maps a unique violation (23505) to SourceAlreadyRegistered so the existing row is kept", async () => {
    const { sources } = store(() => ({ data: null, error: { code: "23505" } }));

    await expect(sources.add(TEAM, LINKS)).rejects.toBeInstanceOf(SourceAlreadyRegistered);
  });

  it("throws a generic error for any other failure, without the database text", async () => {
    const { sources } = store(() => ({ data: null, error: { code: "42501", message: "secret detail" } }));

    await expect(sources.add(TEAM, LINKS)).rejects.toThrow("Could not save the source links");
    await expect(sources.add(TEAM, LINKS)).rejects.not.toThrow(/secret/);
  });
});
