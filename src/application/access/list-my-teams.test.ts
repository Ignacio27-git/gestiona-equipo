import { describe, expect, it } from "vitest";

import { listMyTeams } from "@/application/access/list-my-teams";
import { FORMAT_PRESETS } from "@/domain/team";
import { createInMemoryAccess } from "@/infrastructure/memory/in-memory-access";

const T1 = { id: "t1", name: "Benjamín A", format: FORMAT_PRESETS.F7 };
const T2 = { id: "t2", name: "Alevín B", format: FORMAT_PRESETS.F8 };

describe("listMyTeams", () => {
  it("returns only the teams where the viewer holds a membership", async () => {
    const access = createInMemoryAccess({ teams: [T1, T2], memberships: [{ teamId: "t1", userId: "coachA" }] });

    const result = await listMyTeams({ directory: access.directory }, { userId: "coachA", isClubAdmin: false });

    expect(result).toEqual({ ok: true, value: { teams: [T1], isClubAdmin: false } });
  });

  it("scopes an admin to their own memberships even though the club has more teams (S-CA-13)", async () => {
    const access = createInMemoryAccess({ teams: [T1, T2], memberships: [{ teamId: "t1", userId: "adminC" }] });

    const result = await listMyTeams({ directory: access.directory }, { userId: "adminC", isClubAdmin: true });

    expect(result).toEqual({ ok: true, value: { teams: [T1], isClubAdmin: true } });
  });

  it("flags a club admin who holds no membership, with no teams (S8)", async () => {
    const access = createInMemoryAccess({ teams: [T1, T2], memberships: [] });

    const result = await listMyTeams({ directory: access.directory }, { userId: "adminC", isClubAdmin: true });

    expect(result).toEqual({ ok: true, value: { teams: [], isClubAdmin: true } });
  });

  it("returns an empty list when the viewer has no teams", async () => {
    const access = createInMemoryAccess({ teams: [T1, T2], memberships: [{ teamId: "t1", userId: "coachA" }] });

    const result = await listMyTeams({ directory: access.directory }, { userId: "coachB", isClubAdmin: false });

    expect(result).toEqual({ ok: true, value: { teams: [], isClubAdmin: false } });
  });

  it("carries both the coached teams and the admin flag for an admin who also coaches (R9)", async () => {
    const access = createInMemoryAccess({
      teams: [T1, T2],
      memberships: [
        { teamId: "t1", userId: "adminC" },
        { teamId: "t2", userId: "adminC" },
      ],
    });

    const result = await listMyTeams({ directory: access.directory }, { userId: "adminC", isClubAdmin: true });

    expect(result).toEqual({ ok: true, value: { teams: [T1, T2], isClubAdmin: true } });
  });

  it("reports unauthenticated without touching the directory when there is no viewer", async () => {
    const access = createInMemoryAccess({ teams: [T1], memberships: [{ teamId: "t1", userId: "coachA" }] });

    const result = await listMyTeams({ directory: access.directory }, null);

    expect(result).toEqual({ ok: false, error: "unauthenticated" });
    expect(access.directoryCalls()).toBe(0);
  });
});
