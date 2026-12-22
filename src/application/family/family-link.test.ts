import { describe, expect, it } from "vitest";

import { isFamilyToken } from "@/domain/family";
import { familySetup } from "@/infrastructure/memory/family-fixture";

import {
  createFamilyLink,
  deactivateFamilyLink,
  familyLinkStatus,
  regenerateFamilyLink,
} from "./family-link";

const COACH = { userId: "u-coach", isClubAdmin: false };
const ADMIN = { userId: "u-admin", isClubAdmin: true };

async function created(s: Awaited<ReturnType<typeof familySetup>>): Promise<string> {
  const result = await createFamilyLink(s.deps, COACH, s.teamId);
  if (!result.ok) throw new Error(`setup failed: ${JSON.stringify(result.error)}`);
  return result.value.token;
}

describe("createFamilyLink", () => {
  it("issues a well-formed token and stores only its hash (S-FL-1, FL-5)", async () => {
    const s = await familySetup();

    const result = await createFamilyLink(s.deps, COACH, s.teamId);

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const { token } = result.value;
    expect(isFamilyToken(token)).toBe(true);
    expect(s.links.hashes()).toEqual([s.tokens.hash(token)]);
    expect(s.links.hashes()).not.toContain(token);
  });

  it("issues a different token for every team (S-FL-11)", async () => {
    const s = await familySetup();
    const other = await s.memory.seedTeam("Alevín", { format: s.format, kitName: "Home" });

    const first = await created(s);
    const second = await createFamilyLink(s.deps, COACH, other.teamId);

    expect(second.ok && second.value.token).not.toBe(first);
  });

  it("lets the club admin create it (S-FL-7)", async () => {
    const s = await familySetup();

    const result = await createFamilyLink(s.deps, ADMIN, s.teamId);

    expect(result.ok).toBe(true);
    expect(s.links.hashes()).toHaveLength(1);
  });

  it("refuses a visitor without a session before touching any port (S-FL-9)", async () => {
    const s = await familySetup();

    const result = await createFamilyLink(s.deps, null, s.teamId);

    expect(result).toEqual({ ok: false, error: { kind: "unauthenticated" } });
    expect(s.links.calls()).toBe(0);
    expect(s.memory.calls()).toBe(0);
  });

  it("refuses a coach who cannot see the team, as not-found, without touching the link store (S-FL-8)", async () => {
    const s = await familySetup({ visibleTeams: [] });

    const result = await createFamilyLink(s.deps, COACH, s.teamId);

    expect(result).toEqual({ ok: false, error: { kind: "not-found" } });
    expect(s.links.calls()).toBe(0);
    expect(s.links.hashes()).toEqual([]);
  });

  it("answers exists for a second create and neither adds a row nor discloses the token (S-FL-10)", async () => {
    const s = await familySetup();
    const first = await created(s);
    const before = s.links.hashes();

    const second = await createFamilyLink(s.deps, COACH, s.teamId);

    expect(second).toEqual({ ok: false, error: { kind: "exists" } });
    expect(JSON.stringify(second)).not.toContain(first);
    expect(s.links.hashes()).toEqual(before);
  });

  it("turns a failing store into unavailable without leaking its message", async () => {
    const s = await familySetup({ failLinksWith: new Error("secret connection string") });

    const result = await createFamilyLink(s.deps, COACH, s.teamId);

    expect(result).toEqual({ ok: false, error: { kind: "unavailable" } });
  });
});

describe("familyLinkStatus", () => {
  it("is inactive while no link exists (FL-1)", async () => {
    const s = await familySetup();

    expect(await familyLinkStatus(s.deps, COACH, s.teamId)).toEqual({ ok: true, value: { active: false } });
  });

  it("reports only that a link is active and its dates, never the token (S-FL-2, FL-6)", async () => {
    const s = await familySetup({ now: 1_000 });
    const token = await created(s);

    const status = await familyLinkStatus(s.deps, COACH, s.teamId);

    expect(status).toEqual({ ok: true, value: { active: true, createdAt: 1_000, rotatedAt: null } });
    expect(JSON.stringify(status)).not.toContain(token);
  });

  it("refuses a visitor without a session", async () => {
    const s = await familySetup();

    expect(await familyLinkStatus(s.deps, null, s.teamId)).toEqual({ ok: false, error: { kind: "unauthenticated" } });
  });
});

describe("regenerateFamilyLink", () => {
  it("replaces the hash with a new token's, sets rotated_at and kills the old token (S-FL-3, FL-7)", async () => {
    const s = await familySetup({ now: 1_000 });
    const old = await created(s);
    s.clock.current = 5_000;

    const result = await regenerateFamilyLink(s.deps, COACH, s.teamId, true);

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(isFamilyToken(result.value.token)).toBe(true);
    expect(result.value.token).not.toBe(old);
    expect(s.links.hashes()).toEqual([s.tokens.hash(result.value.token)]);
    expect(s.links.hashes()).not.toContain(s.tokens.hash(old));
    expect(await familyLinkStatus(s.deps, COACH, s.teamId)).toEqual({
      ok: true,
      value: { active: true, createdAt: 1_000, rotatedAt: 5_000 },
    });
  });

  it("changes nothing without the explicit confirmation (S-FL-4)", async () => {
    const s = await familySetup();
    const old = await created(s);

    const result = await regenerateFamilyLink(s.deps, COACH, s.teamId, false);

    expect(result).toEqual({ ok: false, error: { kind: "unconfirmed" } });
    expect(s.links.hashes()).toEqual([s.tokens.hash(old)]);
  });

  it("answers missing when the team has no link", async () => {
    const s = await familySetup();

    const result = await regenerateFamilyLink(s.deps, COACH, s.teamId, true);

    expect(result).toEqual({ ok: false, error: { kind: "missing" } });
    expect(s.links.hashes()).toEqual([]);
  });

  it("lets the club admin regenerate (S-FL-7) and refuses a team the viewer cannot see (S-FL-8)", async () => {
    const s = await familySetup();
    await created(s);
    expect((await regenerateFamilyLink(s.deps, ADMIN, s.teamId, true)).ok).toBe(true);

    const hidden = await familySetup({ visibleTeams: [] });
    expect(await regenerateFamilyLink(hidden.deps, COACH, hidden.teamId, true)).toEqual({
      ok: false,
      error: { kind: "not-found" },
    });
  });
});

describe("deactivateFamilyLink", () => {
  it("deletes the link once confirmed and offers creation again (S-FL-5, FL-8)", async () => {
    const s = await familySetup();
    await created(s);

    const result = await deactivateFamilyLink(s.deps, COACH, s.teamId, true);

    expect(result).toEqual({ ok: true, value: undefined });
    expect(s.links.hashes()).toEqual([]);
    expect(await familyLinkStatus(s.deps, COACH, s.teamId)).toEqual({ ok: true, value: { active: false } });
    expect((await createFamilyLink(s.deps, COACH, s.teamId)).ok).toBe(true);
  });

  it("keeps the link when the confirmation is missing (S-FL-6)", async () => {
    const s = await familySetup();
    const token = await created(s);

    const result = await deactivateFamilyLink(s.deps, COACH, s.teamId, false);

    expect(result).toEqual({ ok: false, error: { kind: "unconfirmed" } });
    expect(s.links.hashes()).toEqual([s.tokens.hash(token)]);
  });

  it("refuses a visitor without a session", async () => {
    const s = await familySetup();
    await created(s);

    expect(await deactivateFamilyLink(s.deps, null, s.teamId, true)).toEqual({
      ok: false,
      error: { kind: "unauthenticated" },
    });
    expect(s.links.hashes()).toHaveLength(1);
  });
});
