import { describe, expect, it } from "vitest";

import { FORMAT_PRESETS } from "@/domain/team";
import { createInMemoryAdmin } from "@/infrastructure/memory/in-memory-admin";

const ANA = { userId: "u-ana", email: "ana@club.test", displayName: "Ana", active: true, isAdmin: false };
const T1 = { id: "t1", name: "Benjamín A", format: FORMAT_PRESETS.F7 };

describe("in-memory admin adapters", () => {
  it("creates accounts, refuses a duplicate email in any letter case and never exposes the password", async () => {
    const admin = createInMemoryAdmin({ accounts: [ANA] });

    const created = await admin.accounts.create({ email: "luis@club.test", displayName: "Luis", password: "0123456789" });
    const duplicate = await admin.accounts.create({ email: "ANA@club.test", displayName: "Otra", password: "0123456789" });

    expect(created.ok && created.value).toMatchObject({ email: "luis@club.test", displayName: "Luis", active: true, isAdmin: false });
    expect(JSON.stringify(created)).not.toContain("0123456789");
    expect(duplicate).toEqual({ ok: false, error: "email-taken" });
    expect(await admin.accounts.get("u-ana")).toEqual(ANA);
    expect(await admin.accounts.get("nobody")).toBeNull();
  });

  it("stores passwords and the active flag per account", async () => {
    const admin = createInMemoryAdmin({ accounts: [ANA] });

    await admin.accounts.setPassword("u-ana", "new-password-1");
    await admin.accounts.setActive("u-ana", false);

    expect(admin.passwordOf("u-ana")).toBe("new-password-1");
    expect((await admin.accounts.get("u-ana"))?.active).toBe(false);
    await admin.accounts.setActive("u-ana", true);
    expect((await admin.accounts.get("u-ana"))?.active).toBe(true);
  });

  it("assigns idempotently, removes, and lists members with their display names", async () => {
    const admin = createInMemoryAdmin({ accounts: [ANA], teams: [T1] });

    await admin.memberships.assign("t1", "u-ana");
    await admin.memberships.assign("t1", "u-ana");
    expect(await admin.memberships.listForTeam("t1")).toEqual([{ userId: "u-ana", displayName: "Ana" }]);

    await admin.memberships.remove("t1", "u-ana");
    expect(await admin.memberships.listForTeam("t1")).toEqual([]);
  });

  it("creates teams with generated ids and finds them", async () => {
    const admin = createInMemoryAdmin();

    const team = await admin.teams.create({ name: "Alevín", format: FORMAT_PRESETS.F8, kitName: "Home" });

    expect(team).toMatchObject({ name: "Alevín", format: FORMAT_PRESETS.F8 });
    expect(await admin.teams.find(team.id)).toEqual(team);
    expect(admin.kitNameOf(team.id)).toBe("Home");
    expect(await admin.teams.find("missing")).toBeNull();
    expect(await admin.teams.listAll()).toEqual([team]);
  });

  it("creates a team with its first kit and its source links together", async () => {
    const admin = createInMemoryAdmin();
    const source = { calendarUrl: "https://example.test/c", teamUrl: "https://example.test/t" };

    const team = await admin.teams.createWithSource({ name: "Alev�n", format: FORMAT_PRESETS.F8, kitName: "Home", source });

    expect(await admin.teams.find(team.id)).toEqual(team);
    expect(admin.kitNameOf(team.id)).toBe("Home");
    expect(admin.sourceOf(team.id)).toEqual(source);
    expect(admin.sourceOf("missing")).toBeUndefined();
  });

  it("counts port calls and can fail every call with a chosen error", async () => {
    const admin = createInMemoryAdmin({ failWith: new Error("boom") });

    await expect(admin.accounts.list()).rejects.toThrow("boom");
    await expect(admin.teams.listAll()).rejects.toThrow("boom");
    expect(admin.calls()).toBe(2);
  });
});
