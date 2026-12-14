import { describe, expect, it, vi } from "vitest";
import { FORMAT_PRESETS } from "@/domain/team";

import type { TeamDetails, TeamStore } from "./ports";
import { asTeamAdmin, asTeamMember } from "./guard";

const TEAM_ID = "a1a1a1a1-a1a1-4a1a-8a1a-a1a1a1a1a1a1";
const details: TeamDetails = {
  id: TEAM_ID,
  name: "Benjamín",
  format: FORMAT_PRESETS.F7,
  kits: [{ id: "k1", name: "Home" }],
  archivedKits: [],
};

function fakeStore(found: TeamDetails | null = details) {
  const load = vi.fn(async () => found);
  const store: TeamStore = { load, updateSettings: vi.fn(async () => {}) };
  return { store, load };
}

const coach = { userId: "u1", isClubAdmin: false };
const admin = { userId: "u2", isClubAdmin: true };
const body = async (team: TeamDetails) => ({ ok: true as const, value: team.name });

describe("asTeamMember", () => {
  it("refuses an unauthenticated viewer without touching any port", async () => {
    const { store, load } = fakeStore();
    const run = vi.fn(body);

    const result = await asTeamMember({ team: store }, null, TEAM_ID, run);

    expect(result).toEqual({ ok: false, error: { kind: "unauthenticated" } });
    expect(load).not.toHaveBeenCalled();
    expect(run).not.toHaveBeenCalled();
  });

  it("answers not-found for a malformed team id without touching any port", async () => {
    const { store, load } = fakeStore();

    expect(await asTeamMember({ team: store }, coach, "not-a-uuid", body)).toEqual({
      ok: false,
      error: { kind: "not-found" },
    });
    expect(load).not.toHaveBeenCalled();
  });

  it("answers not-found when the team is hidden or missing, running no body", async () => {
    const { store } = fakeStore(null);
    const run = vi.fn(body);

    expect(await asTeamMember({ team: store }, coach, TEAM_ID, run)).toEqual({ ok: false, error: { kind: "not-found" } });
    expect(run).not.toHaveBeenCalled();
  });

  it("runs the body with the loaded team", async () => {
    const { store } = fakeStore();

    expect(await asTeamMember({ team: store }, coach, TEAM_ID.toUpperCase(), body)).toEqual({ ok: true, value: "Benjamín" });
  });

  it("turns a thrown error into unavailable and drops its message", async () => {
    const { store } = fakeStore();

    const result = await asTeamMember({ team: store }, coach, TEAM_ID, async () => {
      throw new Error("secret detail");
    });

    expect(result).toEqual({ ok: false, error: { kind: "unavailable" } });
  });
});

describe("asTeamAdmin", () => {
  it("refuses a coach as forbidden before any port is touched", async () => {
    const { store, load } = fakeStore();
    const run = vi.fn(body);

    expect(await asTeamAdmin({ team: store }, coach, TEAM_ID, run)).toEqual({ ok: false, error: { kind: "forbidden" } });
    expect(load).not.toHaveBeenCalled();
    expect(run).not.toHaveBeenCalled();
  });

  it("refuses an unauthenticated viewer", async () => {
    const { store } = fakeStore();

    expect(await asTeamAdmin({ team: store }, null, TEAM_ID, body)).toEqual({ ok: false, error: { kind: "unauthenticated" } });
  });

  it("lets a club admin through, member or not", async () => {
    const { store } = fakeStore();

    expect(await asTeamAdmin({ team: store }, admin, TEAM_ID, body)).toEqual({ ok: true, value: "Benjamín" });
  });
});
