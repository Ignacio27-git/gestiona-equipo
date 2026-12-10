import { describe, expect, it } from "vitest";

import { FORMAT_PRESETS } from "@/domain/team";
import { createInMemoryAccess } from "@/infrastructure/memory/in-memory-access";

const T1 = { id: "t1", name: "Benjamín A", format: FORMAT_PRESETS.F7 };

describe("in-memory access adapter", () => {
  it("lists only teams of the given user and returns defensive copies", async () => {
    const access = createInMemoryAccess({
      teams: [T1, { id: "t2", name: "Otro", format: FORMAT_PRESETS.F8 }],
      memberships: [{ teamId: "t1", userId: "u1" }],
    });

    const mine = await access.directory.listMine("u1");
    (mine[0] as { name: string }).name = "changed";

    expect(await access.directory.listMine("u1")).toEqual([T1]);
    expect(await access.directory.listMine("u2")).toEqual([]);
    expect(access.directoryCalls()).toBe(3);
  });

  it("resolves the viewer from the current session", async () => {
    const access = createInMemoryAccess({
      accounts: [{ userId: "u1", email: "a@b.test", password: "0123456789" }],
      admins: ["u1"],
    });

    expect(await access.viewers.current()).toBeNull();
    await access.authenticator.signIn("a@b.test", "0123456789");
    expect(await access.viewers.current()).toEqual({ userId: "u1", isClubAdmin: true });
  });
});
