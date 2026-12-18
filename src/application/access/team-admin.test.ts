import { describe, expect, it } from "vitest";

import {
  assignCoach,
  createTeam,
  listTeams,
  removeCoach,
  teamAssignments,
} from "@/application/access/team-admin";
import type { Viewer } from "@/application/access/viewer";
import { asAdmin, type AdminResult } from "@/application/access/admin-guard";
import { err, ok } from "@/domain/shared/result";
import { getFormatPreset } from "@/domain/team";
import { createInMemoryAdmin } from "@/infrastructure/memory/in-memory-admin";

const ADMIN_ID = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
const ANA_ID = "11111111-1111-1111-1111-111111111111";
const LUIS_ID = "22222222-2222-2222-2222-222222222222";
const GONE_ID = "33333333-3333-3333-3333-333333333333";
const T1_ID = "a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1";
const T2_ID = "b2b2b2b2-b2b2-b2b2-b2b2-b2b2b2b2b2b2";
const MISSING_TEAM = "99999999-9999-9999-9999-999999999999";

const ADMIN: Viewer = { userId: ADMIN_ID, isClubAdmin: true };
const COACH: Viewer = { userId: ANA_ID, isClubAdmin: false };

function setup(failWith?: Error) {
  const admin = createInMemoryAdmin({
    accounts: [
      { userId: ADMIN_ID, email: "admin@club.test", displayName: "Admin", active: true, isAdmin: true },
      { userId: ANA_ID, email: "ana@club.test", displayName: "Ana", active: true, isAdmin: false },
      { userId: LUIS_ID, email: "luis@club.test", displayName: "Luis", active: true, isAdmin: false },
      { userId: GONE_ID, email: "gone@club.test", displayName: "Baja", active: false, isAdmin: false },
    ],
    teams: [
      { id: T2_ID, name: "Alevín B", format: getFormatPreset("F8") },
      { id: T1_ID, name: "Benjamín A", format: getFormatPreset("F7") },
    ],
    memberships: [{ teamId: T1_ID, userId: ANA_ID }],
    failWith,
  });
  return { admin, deps: { accounts: admin.accounts, teams: admin.teams, memberships: admin.memberships } };
}

type Deps = ReturnType<typeof setup>["deps"];

describe("every admin team action refuses before touching a port (S-CA-1, S-CA-2)", () => {
  const actions: [string, (deps: Deps, viewer: Viewer | null) => Promise<unknown>][] = [
    ["listTeams", (deps, viewer) => listTeams(deps, viewer)],
    ["createTeam", (deps, viewer) => createTeam(deps, viewer, { name: "Nuevo", preset: "F7", kitName: "Home" })],
    ["teamAssignments", (deps, viewer) => teamAssignments(deps, viewer, T1_ID)],
    ["assignCoach", (deps, viewer) => assignCoach(deps, viewer, { teamId: T1_ID, userId: LUIS_ID })],
    ["removeCoach", (deps, viewer) => removeCoach(deps, viewer, { teamId: T1_ID, userId: ANA_ID })],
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

describe("listTeams", () => {
  it("lists every team of the club by name, not only the admin's own", async () => {
    const { deps } = setup();

    const result = await listTeams(deps, ADMIN);

    expect(result.ok && result.value.map((team) => team.name)).toEqual(["Alevín B", "Benjamín A"]);
  });
});

describe("createTeam", () => {
  it.each([
    ["F7", 7],
    ["F8", 8],
    ["F11", 11],
  ] as const)("creates a team from the %s preset with that exact format (S-CA-7)", async (preset, players) => {
    const { deps } = setup();

    const result = await createTeam(deps, ADMIN, { name: "  Prebenjamín  ", preset, kitName: " Home " });

    expect(result.ok && result.value.name).toBe("Prebenjamín");
    expect(result.ok && result.value.format).toEqual(getFormatPreset(preset));
    expect(result.ok && result.value.format.playersOnField).toBe(players);
    const listed = await listTeams(deps, ADMIN);
    expect(listed.ok && listed.value.map((team) => team.name)).toContain("Prebenjamín");
  });

  it("rejects a format that is not a preset and an empty or oversized name, creating nothing (S-CA-7)", async () => {
    const { admin, deps } = setup();

    const badFormat = await createTeam(deps, ADMIN, { name: "Nuevo", preset: "F9", kitName: "Home" });
    const badName = await createTeam(deps, ADMIN, { name: "  ", preset: "F7", kitName: "Home" });
    const longName = await createTeam(deps, ADMIN, { name: "x".repeat(61), preset: "F7", kitName: "Home" });

    expect(badFormat).toEqual({ ok: false, error: { kind: "invalid", issues: [{ field: "format", code: "invalid" }] } });
    expect(badName).toEqual({ ok: false, error: { kind: "invalid", issues: [{ field: "name", code: "required" }] } });
    expect(longName).toEqual({
      ok: false,
      error: { kind: "invalid", issues: [{ field: "name", code: "too-long", max: 60 }] },
    });
    expect(admin.calls()).toBe(0);
  });

  it("does not trust a preset id that merely looks like an object key", async () => {
    const { admin, deps } = setup();

    const result = await createTeam(deps, ADMIN, { name: "Nuevo", preset: "constructor", kitName: "Home" });

    expect(result.ok).toBe(false);
    expect(admin.calls()).toBe(0);
  });
});

describe("createTeam with a first kit (S-SMU-7)", () => {
  it("creates the team together with its first kit, trimmed", async () => {
    const { admin, deps } = setup();

    const result = await createTeam(deps, ADMIN, { name: "Nuevo", preset: "F7", kitName: "  Home " });

    expect(result.ok).toBe(true);
    expect(result.ok && admin.kitNameOf(result.value.id)).toBe("Home");
  });

  it.each([
    ["empty", "   ", { field: "kitName", code: "required" }],
    ["missing", undefined, { field: "kitName", code: "required" }],
    ["too long", "k".repeat(61), { field: "kitName", code: "too-long", max: 60 }],
  ])("rejects a %s kit name and creates no team", async (_label, kitName, issue) => {
    const { admin, deps } = setup();

    const result = await createTeam(deps, ADMIN, { name: "Nuevo", preset: "F7", kitName });

    expect(result).toEqual({ ok: false, error: { kind: "invalid", issues: [issue] } });
    expect(admin.calls()).toBe(0);
  });

  it("reports the name, format and kit issues together", async () => {
    const { deps } = setup();

    const result = await createTeam(deps, ADMIN, { name: " ", preset: "F9", kitName: "" });

    expect(!result.ok && result.error.kind === "invalid" && result.error.issues.map((i) => i.field)).toEqual([
      "name",
      "format",
      "kitName",
    ]);
  });
});

describe("teamAssignments", () => {
  it("shows the team, its coaches and the active accounts that can still be assigned", async () => {
    const { deps } = setup();

    const result = await teamAssignments(deps, ADMIN, T1_ID);

    expect(result.ok && result.value.team.name).toBe("Benjamín A");
    expect(result.ok && result.value.members).toEqual([{ userId: ANA_ID, displayName: "Ana" }]);
    // Luis and the admin can be assigned (an admin may be a coach too, CA-10); the deactivated account cannot.
    expect(result.ok && result.value.available.map((a) => a.displayName)).toEqual(["Admin", "Luis"]);
  });

  it("reports an unknown team and a malformed id", async () => {
    const { deps } = setup();

    expect(await teamAssignments(deps, ADMIN, MISSING_TEAM)).toEqual({ ok: false, error: { kind: "not-found" } });
    expect(await teamAssignments(deps, ADMIN, "nope")).toEqual({
      ok: false,
      error: { kind: "invalid", issues: [{ field: "teamId", code: "invalid" }] },
    });
  });
});

describe("assignCoach / removeCoach", () => {
  it("assigns a coach and the repeat is an idempotent success (S-CA-8)", async () => {
    const { admin, deps } = setup();

    expect(await assignCoach(deps, ADMIN, { teamId: T1_ID, userId: LUIS_ID })).toEqual({ ok: true, value: undefined });
    expect(await assignCoach(deps, ADMIN, { teamId: T1_ID, userId: LUIS_ID })).toEqual({ ok: true, value: undefined });

    expect(admin.membersOf(T1_ID).sort()).toEqual([ANA_ID, LUIS_ID].sort());
  });

  it("refuses an unknown team, an unknown account or malformed ids without assigning", async () => {
    const { admin, deps } = setup();

    expect(await assignCoach(deps, ADMIN, { teamId: MISSING_TEAM, userId: LUIS_ID })).toEqual({
      ok: false,
      error: { kind: "not-found" },
    });
    expect(await assignCoach(deps, ADMIN, { teamId: T1_ID, userId: MISSING_TEAM })).toEqual({
      ok: false,
      error: { kind: "not-found" },
    });
    expect(await assignCoach(deps, ADMIN, { teamId: "x", userId: "y" })).toEqual({
      ok: false,
      error: {
        kind: "invalid",
        issues: [
          { field: "teamId", code: "invalid" },
          { field: "userId", code: "invalid" },
        ],
      },
    });
    expect(admin.membersOf(T1_ID)).toEqual([ANA_ID]);
  });

  it("removes a coach from a team and leaves the account alone (S-CA-9)", async () => {
    const { admin, deps } = setup();

    expect(await removeCoach(deps, ADMIN, { teamId: T1_ID, userId: ANA_ID })).toEqual({ ok: true, value: undefined });

    expect(admin.membersOf(T1_ID)).toEqual([]);
    expect((await admin.accounts.get(ANA_ID))?.active).toBe(true);
  });

  it("treats removing someone who is not a member as done", async () => {
    const { admin, deps } = setup();

    expect(await removeCoach(deps, ADMIN, { teamId: T1_ID, userId: LUIS_ID })).toEqual({ ok: true, value: undefined });
    expect(admin.membersOf(T1_ID)).toEqual([ANA_ID]);
  });

  it("hides what the backend said when it fails (S-CA-15)", async () => {
    const { deps } = setup(new Error("sb_secret_TOPSECRET"));

    const result = await assignCoach(deps, ADMIN, { teamId: T1_ID, userId: LUIS_ID });

    expect(result).toEqual({ ok: false, error: { kind: "unavailable" } });
    expect(JSON.stringify(result)).not.toContain("TOPSECRET");
  });
});

describe("asAdmin with a feature failure type", () => {
  it("lets the body return its own failure next to the admin ones and keeps both in the type", async () => {
    type Custom = { readonly kind: "custom" };
    const denied = await asAdmin<string, Custom>(COACH, async () => ok("never"));
    const custom = await asAdmin<string, Custom>(ADMIN, async () => err({ kind: "custom" }));
    const typed: AdminResult<string> | typeof custom = denied;

    expect(typed).toEqual({ ok: false, error: { kind: "forbidden" } });
    expect(custom).toEqual({ ok: false, error: { kind: "custom" } });
  });

  it("accepts the calendarUrl and teamUrl issue fields", async () => {
    const result = await asAdmin(ADMIN, async () => err({ kind: "invalid", issues: [{ field: "teamUrl", code: "invalid" }] }));
    expect(result).toEqual({ ok: false, error: { kind: "invalid", issues: [{ field: "teamUrl", code: "invalid" }] } });
  });
});
