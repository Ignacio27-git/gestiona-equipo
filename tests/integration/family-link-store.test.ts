// @vitest-environment node
import { createHash, randomBytes, randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { FORMAT_PRESETS } from "@/domain/team";
import { createFamilyCalendarSource } from "@/infrastructure/supabase/family-calendar-source";
import { createFamilyLinkStore } from "@/infrastructure/supabase/family-link-store";

import { admin, cleanup, createAnonClient, createClubAdmin, createCoach, createTeamWithoutMembers, type Coach } from "./support";

// The family link against the real database: the coach writes the hash under RLS, an anonymous cookieless client
// reads the calendar through the one anon RPC, and a rotated or deleted hash stops working at once.

const issue = () => randomBytes(32).toString("base64url");
const hashOf = (token: string) => createHash("sha256").update(token, "utf8").digest("hex");

let owner: Coach;
let outsider: Coach;
let clubAdmin: Awaited<ReturnType<typeof createClubAdmin>>;

beforeAll(async () => {
  owner = await createCoach("family-owner");
  outsider = await createCoach("family-outsider");
  clubAdmin = await createClubAdmin("family-admin");
});

afterAll(cleanup);

const readAsAnon = (tokenHash: string) => createFamilyCalendarSource(createAnonClient()).read(tokenHash);

async function seedMatches(teamId: string): Promise<void> {
  const rows = [
    { team_id: teamId, opponent: "Rival Uno", is_home: true, match_date: "2026-12-10", kickoff_at: "2026-12-10T10:00:00Z", round: 7, competition: "4a Andaluza" },
    { team_id: teamId, opponent: "Rival Dos", is_home: false, match_date: "2026-12-28", kickoff_at: null },
    { team_id: teamId, opponent: "Archivado FC", is_home: true, match_date: "2026-12-12", archived_at: new Date().toISOString() },
  ];
  for (const row of rows) {
    const inserted = await admin.from("matches").insert({ id: randomUUID(), ...row, format: FORMAT_PRESETS.F7 });
    if (inserted.error) throw new Error(`Could not seed the match: ${inserted.error.message}`);
  }
}

describe("family link over Supabase", () => {
  it("a member creates the link and an anonymous client reads only the basic fields of the live matches", async () => {
    await seedMatches(owner.teamId);
    const token = issue();
    const store = createFamilyLinkStore(owner.client);

    expect(await store.status(owner.teamId)).toBeNull();
    expect(await store.create(owner.teamId, hashOf(token))).toBe("created");
    expect(await store.status(owner.teamId)).toMatchObject({ rotatedAt: null });
    expect(await store.create(owner.teamId, hashOf(issue()))).toBe("exists");

    const calendar = await readAsAnon(hashOf(token));
    expect(calendar?.teamName).toContain("family-owner");
    expect(calendar?.matches.map((match) => match.opponent)).toEqual(["Rival Uno", "Rival Dos"]);
    expect(calendar?.matches[0]).toEqual({
      id: "000000",
      date: "2026-12-10",
      kickoffAt: Date.parse("2026-12-10T10:00:00Z"),
      opponent: "Rival Uno",
      isHome: true,
      round: 7,
      competition: "4a Andaluza",
      format: FORMAT_PRESETS.F7,
      events: [],
      guests: [],
    });
    expect(calendar?.matches[1]).toMatchObject({ kickoffAt: null, isHome: false, round: null, competition: null });

    // The raw document carries exactly the whitelist: no match ids, venue or kit; events are score-only (5.2).
    const raw = await createAnonClient().rpc("family_calendar", { p_token_hash: hashOf(token) });
    const document = raw.data as { team_name: string; matches: Record<string, unknown>[] };
    expect(Object.keys(document).sort()).toEqual(["archived_scorers", "matches", "players", "team_name"]);
    for (const match of document.matches) {
      expect(Object.keys(match).sort()).toEqual([
        "competition",
        "events",
        "format",
        "guests",
        "is_home",
        "kickoff_at",
        "match_date",
        "opponent",
        "round",
      ]);
    }
  });

  it("anon has no table access, and coaches cannot select the hash", async () => {
    const hash = hashOf(issue());
    await createFamilyLinkStore(owner.client).remove(owner.teamId);
    await createFamilyLinkStore(owner.client).create(owner.teamId, hash);

    const anon = createAnonClient();
    expect((await anon.from("team_family_links").select("team_id")).error).not.toBeNull();
    expect((await anon.from("matches").select("id")).error).not.toBeNull();

    const selected = await owner.client.from("team_family_links").select("token_hash");
    expect(selected.error).not.toBeNull();
    expect(selected.data ?? null).toBeNull();
  });

  it("regenerating kills the old hash at once and the new one works", async () => {
    const store = createFamilyLinkStore(owner.client);
    await store.remove(owner.teamId);
    const first = issue();
    const second = issue();
    await store.create(owner.teamId, hashOf(first));
    expect(await readAsAnon(hashOf(first))).not.toBeNull();

    expect(await store.rotate(owner.teamId, hashOf(second))).toBe("rotated");
    expect(await readAsAnon(hashOf(first))).toBeNull();
    expect(await readAsAnon(hashOf(second))).not.toBeNull();
    expect((await store.status(owner.teamId))?.rotatedAt).not.toBeNull();
  });

  it("deactivating kills the hash, and a malformed or unknown hash answers null without an error", async () => {
    const store = createFamilyLinkStore(owner.client);
    await store.remove(owner.teamId);
    const token = issue();
    await store.create(owner.teamId, hashOf(token));
    await store.remove(owner.teamId);

    expect(await store.status(owner.teamId)).toBeNull();
    expect(await readAsAnon(hashOf(token))).toBeNull();
    expect(await readAsAnon(hashOf(issue()))).toBeNull();
    expect(await readAsAnon("not-a-hash")).toBeNull();
    expect(await store.rotate(owner.teamId, hashOf(issue()))).toBe("missing");
  });

  it("a coach who is not a member of the team cannot create, rotate, remove or read its link", async () => {
    const owners = createFamilyLinkStore(owner.client);
    await owners.remove(owner.teamId);
    const token = issue();
    await owners.create(owner.teamId, hashOf(token));

    const stranger = createFamilyLinkStore(outsider.client);
    expect(await stranger.status(owner.teamId)).toBeNull();
    await expect(stranger.create(await emptyTeam(), hashOf(issue()))).rejects.toThrow();
    // RLS filters the row away: the update matches nothing and the delete changes nothing.
    expect(await stranger.rotate(owner.teamId, hashOf(issue()))).toBe("missing");
    await stranger.remove(owner.teamId);

    expect(await readAsAnon(hashOf(token))).not.toBeNull();
    expect(await owners.status(owner.teamId)).not.toBeNull();
  });

  it("the club admin manages the link of any team, members or not", async () => {
    const teamId = await createTeamWithoutMembers("family-free");
    const store = createFamilyLinkStore(clubAdmin.client);
    const first = issue();
    const second = issue();

    expect(await store.create(teamId, hashOf(first))).toBe("created");
    expect(await store.status(teamId)).not.toBeNull();
    expect(await readAsAnon(hashOf(first))).not.toBeNull();
    expect(await store.rotate(teamId, hashOf(second))).toBe("rotated");
    expect(await readAsAnon(hashOf(first))).toBeNull();
    await store.remove(teamId);
    expect(await readAsAnon(hashOf(second))).toBeNull();
    expect(await store.status(teamId)).toBeNull();
  });
});

async function emptyTeam(): Promise<string> {
  return createTeamWithoutMembers("family-other");
}
