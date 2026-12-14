import { describe, expect, it } from "vitest";

import {
  createCoach,
  deactivateCoach,
  listCoaches,
  reactivateCoach,
  resetCoachPassword,
} from "@/application/access/coach-accounts";
import type { Viewer } from "@/application/access/viewer";
import { createInMemoryAdmin } from "@/infrastructure/memory/in-memory-admin";

const ADMIN_ID = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
const OTHER_ADMIN_ID = "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb";
const ANA_ID = "11111111-1111-1111-1111-111111111111";
const LUIS_ID = "22222222-2222-2222-2222-222222222222";

const ADMIN: Viewer = { userId: ADMIN_ID, isClubAdmin: true };
const COACH: Viewer = { userId: ANA_ID, isClubAdmin: false };

const accounts = () => [
  { userId: ADMIN_ID, email: "admin@club.test", displayName: "Zeta Admin", active: true, isAdmin: true },
  { userId: OTHER_ADMIN_ID, email: "otro@club.test", displayName: "Otro Admin", active: true, isAdmin: true },
  { userId: ANA_ID, email: "ana@club.test", displayName: "Ana", active: true, isAdmin: false },
  { userId: LUIS_ID, email: "luis@club.test", displayName: "Luis", active: false, isAdmin: false },
];

function setup(failWith?: Error) {
  const admin = createInMemoryAdmin({ accounts: accounts(), failWith });
  return { admin, deps: { accounts: admin.accounts } };
}

const VALID = { email: "  Nuevo@Club.Test ", displayName: "  Nuevo Coach ", password: "0123456789" };

describe("every admin account action refuses before touching a port (S-CA-1, S-CA-2)", () => {
  const actions: [string, (deps: ReturnType<typeof setup>["deps"], viewer: Viewer | null) => Promise<unknown>][] = [
    ["listCoaches", (deps, viewer) => listCoaches(deps, viewer)],
    ["createCoach", (deps, viewer) => createCoach(deps, viewer, VALID)],
    ["resetCoachPassword", (deps, viewer) => resetCoachPassword(deps, viewer, { userId: LUIS_ID, password: "0123456789" })],
    ["deactivateCoach", (deps, viewer) => deactivateCoach(deps, viewer, { userId: ANA_ID })],
    ["reactivateCoach", (deps, viewer) => reactivateCoach(deps, viewer, { userId: LUIS_ID })],
  ];

  it.each(actions)("%s is forbidden for a coach and has no side effects", async (_name, run) => {
    const { admin, deps } = setup();

    expect(await run(deps, COACH)).toEqual({ ok: false, error: { kind: "forbidden" } });
    expect(admin.calls()).toBe(0);
  });

  it.each(actions)("%s needs a session and has no side effects", async (_name, run) => {
    const { admin, deps } = setup();

    expect(await run(deps, null)).toEqual({ ok: false, error: { kind: "unauthenticated" } });
    expect(admin.calls()).toBe(0);
  });
});

describe("listCoaches", () => {
  it("lists every account by name, deactivated ones flagged (CA-3, S-CA-10)", async () => {
    const { deps } = setup();

    const result = await listCoaches(deps, ADMIN);

    expect(result.ok && result.value.map((a) => [a.displayName, a.active, a.isAdmin])).toEqual([
      ["Ana", true, false],
      ["Luis", false, false],
      ["Otro Admin", true, true],
      ["Zeta Admin", true, true],
    ]);
  });
});

describe("createCoach", () => {
  it("creates an active non-admin account with a lowercased trimmed email and no password in the result (S-CA-3)", async () => {
    const { admin, deps } = setup();

    const result = await createCoach(deps, ADMIN, VALID);

    expect(result.ok && result.value).toMatchObject({
      email: "nuevo@club.test",
      displayName: "Nuevo Coach",
      active: true,
      isAdmin: false,
    });
    expect(JSON.stringify(result)).not.toContain(VALID.password);
    const created = await admin.accounts.get(result.ok ? result.value.userId : "");
    expect(created?.email).toBe("nuevo@club.test");
    expect(admin.passwordOf(result.ok ? result.value.userId : "")).toBe("0123456789");
  });

  it("rejects a password of 9 characters and accepts one of 10 (S-CA-4)", async () => {
    const { admin, deps } = setup();

    const short = await createCoach(deps, ADMIN, { ...VALID, password: "012345678" });

    expect(short).toEqual({
      ok: false,
      error: { kind: "invalid", issues: [{ field: "password", code: "too-short", min: 10 }] },
    });
    expect(admin.calls()).toBe(0);
    expect((await createCoach(deps, ADMIN, { ...VALID, password: "0123456789" })).ok).toBe(true);
  });

  it("reports every invalid field at once without calling a port (S-CA-7 style validation)", async () => {
    const { admin, deps } = setup();

    const result = await createCoach(deps, ADMIN, { email: "not-an-email", displayName: "   ", password: 42 });

    expect(result).toEqual({
      ok: false,
      error: {
        kind: "invalid",
        issues: [
          { field: "email", code: "invalid" },
          { field: "displayName", code: "required" },
          { field: "password", code: "required" },
        ],
      },
    });
    expect(admin.calls()).toBe(0);
  });

  it("rejects a name over 60 characters and accepts exactly 60", async () => {
    const { deps } = setup();

    const long = await createCoach(deps, ADMIN, { ...VALID, displayName: "x".repeat(61) });
    const edge = await createCoach(deps, ADMIN, { ...VALID, displayName: "x".repeat(60) });

    expect(long).toEqual({
      ok: false,
      error: { kind: "invalid", issues: [{ field: "displayName", code: "too-long", max: 60 }] },
    });
    expect(edge.ok).toBe(true);
  });

  it("returns a typed duplicate error for an email that already has an account, in any letter case (S-CA-5)", async () => {
    const { deps } = setup();

    const result = await createCoach(deps, ADMIN, { ...VALID, email: "ANA@club.test" });

    expect(result).toEqual({ ok: false, error: { kind: "invalid", issues: [{ field: "email", code: "duplicate" }] } });
  });

  it("hides what the backend said when it fails (S-CA-3, S-CA-15)", async () => {
    const { deps } = setup(new Error("sb_secret_TOPSECRET connection string password=hunter2"));

    const result = await createCoach(deps, ADMIN, VALID);

    expect(result).toEqual({ ok: false, error: { kind: "unavailable" } });
    expect(JSON.stringify(result)).not.toMatch(/TOPSECRET|hunter2|0123456789/);
  });
});

describe("resetCoachPassword", () => {
  it("sets the new password of a coach (S-CA-6)", async () => {
    const { admin, deps } = setup();

    const result = await resetCoachPassword(deps, ADMIN, { userId: ANA_ID, password: "another-password" });

    expect(result).toEqual({ ok: true, value: undefined });
    expect(admin.passwordOf(ANA_ID)).toBe("another-password");
  });

  it("rejects short passwords, malformed ids and unknown accounts before changing anything", async () => {
    const { admin, deps } = setup();

    const short = await resetCoachPassword(deps, ADMIN, { userId: ANA_ID, password: "short" });
    const badId = await resetCoachPassword(deps, ADMIN, { userId: "not-a-uuid", password: "another-password" });
    const unknown = await resetCoachPassword(deps, ADMIN, {
      userId: "99999999-9999-9999-9999-999999999999",
      password: "another-password",
    });

    expect(short).toEqual({
      ok: false,
      error: { kind: "invalid", issues: [{ field: "password", code: "too-short", min: 10 }] },
    });
    expect(badId).toEqual({ ok: false, error: { kind: "invalid", issues: [{ field: "userId", code: "invalid" }] } });
    expect(unknown).toEqual({ ok: false, error: { kind: "not-found" } });
    expect(admin.passwordOf(ANA_ID)).toBeUndefined();
  });

  it("never resets the password of an admin account", async () => {
    const { admin, deps } = setup();

    const result = await resetCoachPassword(deps, ADMIN, { userId: OTHER_ADMIN_ID, password: "another-password" });

    expect(result).toEqual({ ok: false, error: { kind: "protected", reason: "admin" } });
    expect(admin.passwordOf(OTHER_ADMIN_ID)).toBeUndefined();
  });
});

describe("deactivateCoach / reactivateCoach", () => {
  it("deactivates a coach and keeps the account (S-CA-10)", async () => {
    const { admin, deps } = setup();

    const result = await deactivateCoach(deps, ADMIN, { userId: ANA_ID });

    expect(result).toEqual({ ok: true, value: undefined });
    expect((await admin.accounts.get(ANA_ID))?.active).toBe(false);
  });

  it("refuses to deactivate the admin's own account (S-CA-11)", async () => {
    const { admin, deps } = setup();

    const result = await deactivateCoach(deps, ADMIN, { userId: ADMIN_ID });

    expect(result).toEqual({ ok: false, error: { kind: "protected", reason: "self" } });
    expect((await admin.accounts.get(ADMIN_ID))?.active).toBe(true);
  });

  it("refuses to deactivate another admin", async () => {
    const { admin, deps } = setup();

    const result = await deactivateCoach(deps, ADMIN, { userId: OTHER_ADMIN_ID });

    expect(result).toEqual({ ok: false, error: { kind: "protected", reason: "admin" } });
    expect((await admin.accounts.get(OTHER_ADMIN_ID))?.active).toBe(true);
  });

  it("reports unknown accounts and malformed ids", async () => {
    const { deps } = setup();

    expect(await deactivateCoach(deps, ADMIN, { userId: "99999999-9999-9999-9999-999999999999" })).toEqual({
      ok: false,
      error: { kind: "not-found" },
    });
    expect(await deactivateCoach(deps, ADMIN, { userId: 5 })).toEqual({
      ok: false,
      error: { kind: "invalid", issues: [{ field: "userId", code: "invalid" }] },
    });
  });

  it("reactivates a deactivated coach, and doing it twice is harmless", async () => {
    const { admin, deps } = setup();

    expect(await reactivateCoach(deps, ADMIN, { userId: LUIS_ID })).toEqual({ ok: true, value: undefined });
    expect(await reactivateCoach(deps, ADMIN, { userId: LUIS_ID })).toEqual({ ok: true, value: undefined });
    expect((await admin.accounts.get(LUIS_ID))?.active).toBe(true);
  });

  it("hides what the backend said when it fails", async () => {
    const { deps } = setup(new Error("sb_secret_TOPSECRET"));

    const result = await deactivateCoach(deps, ADMIN, { userId: ANA_ID });

    expect(result).toEqual({ ok: false, error: { kind: "unavailable" } });
  });
});
