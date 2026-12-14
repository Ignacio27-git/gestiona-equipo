import { beforeEach, describe, expect, it } from "vitest";

import { createMatch, type Match } from "@/domain/match";
import { FORMAT_PRESETS } from "@/domain/team";

import type { MatchStore } from "./ports";

/** A fresh, empty subject: `seedTeam` creates a team with one active kit; `archiveKit` archives that kit. */
export interface MatchSubject {
  readonly matches: MatchStore;
  seedTeam(name: string): Promise<{ teamId: string; kitId: string }>;
  archiveKit(teamId: string, kitId: string): Promise<void>;
}

let counter = 0;
/** Unique, uuid-shaped ids so the same suite can run against a real database. */
const id = (): string => `10000000-0000-4000-8000-${String(++counter).padStart(12, "0")}`;

function match(teamId: string, extra: Partial<Parameters<typeof createMatch>[0]> = {}): Match {
  const result = createMatch({
    id: id(),
    teamId,
    opponent: "Betis",
    isHome: true,
    date: "2026-12-20",
    format: FORMAT_PRESETS.F7,
    ...extra,
  });
  if (!result.ok) throw new Error(`fixture invalid: ${JSON.stringify(result.error)}`);
  return result.value;
}

const ids = (matches: readonly Match[]) => matches.map((m) => m.id).sort();

/**
 * Behavior every MatchStore adapter must show (R12): create, find, update, list by team, archive and
 * restore, archived versus active, per-team isolation, kit reference surviving a kit archive, snapshot and
 * null-time round trips, and no delete operation.
 */
export function describeMatchStoreContract(name: string, createSubject: () => Promise<MatchSubject> | MatchSubject): void {
  describe(`${name} implements the match store contract`, () => {
    let subject: MatchSubject;
    let teamId: string;
    let kitId: string;
    let otherTeamId: string;

    beforeEach(async () => {
      subject = await createSubject();
      ({ teamId, kitId } = await subject.seedTeam("Benjamín"));
      ({ teamId: otherTeamId } = await subject.seedTeam("Alevín"));
    });

    const store = () => subject.matches;
    const active = (team = teamId) => store().list(team, { archived: false });
    const archived = (team = teamId) => store().list(team, { archived: true });

    it("round-trips a timed match with all its fields", async () => {
      const created = match(teamId, {
        kitId,
        isHome: false,
        kickoffAt: Date.UTC(2026, 11, 20, 15, 0),
        round: 7,
        competition: "Liga",
      });
      await store().create(teamId, created);
      expect(await store().find(teamId, created.id)).toEqual({ match: created, archived: false });
    });

    it("round-trips a date-only match with a null time, kit, round and competition", async () => {
      const created = match(teamId);
      await store().create(teamId, created);
      const found = await store().find(teamId, created.id);
      expect(found?.match).toEqual(created);
      expect(found?.match).toMatchObject({ kickoffAt: null, kitId: null, round: null, competition: null });
    });

    it("keeps the per-match format snapshot independent of the team format (S9.1-S9.3)", async () => {
      const snapshot = { ...FORMAT_PRESETS.F7, periodMinutes: 20 };
      const created = match(teamId, { format: snapshot });
      await store().create(teamId, created);
      const found = await store().find(teamId, created.id);
      expect(found?.match.format).toEqual({ ...FORMAT_PRESETS.F7, periodMinutes: 20 });
      expect(found?.match.format.periodMinutes).not.toBe(FORMAT_PRESETS.F7.periodMinutes);
    });

    it("never hands out a value that aliases the stored one", async () => {
      const created = match(teamId);
      await store().create(teamId, created);
      const first = await store().find(teamId, created.id);
      (first?.match.format as { periodMinutes: number }).periodMinutes = 1;
      expect((await store().find(teamId, created.id))?.match.format.periodMinutes).toBe(created.format.periodMinutes);
    });

    it("lists only the active matches of the team", async () => {
      const a = match(teamId, { opponent: "A" });
      const b = match(teamId, { opponent: "B" });
      await store().create(teamId, a);
      await store().create(teamId, b);
      await store().archive(teamId, b.id);
      expect(ids(await active())).toEqual([a.id]);
      expect(ids(await archived())).toEqual([b.id]);
    });

    it("hides an archived match from the active list but still resolves it by id (S8.1)", async () => {
      const a = match(teamId);
      await store().create(teamId, a);
      await store().archive(teamId, a.id);
      expect(await active()).toEqual([]);
      expect(await store().find(teamId, a.id)).toEqual({ match: a, archived: true });
    });

    it("restores an archived match into the active list", async () => {
      const a = match(teamId);
      await store().create(teamId, a);
      await store().archive(teamId, a.id);
      await store().restore(teamId, a.id);
      expect(ids(await active())).toEqual([a.id]);
      expect((await store().find(teamId, a.id))?.archived).toBe(false);
    });

    it("archives and restores idempotently (S8.2)", async () => {
      const a = match(teamId);
      await store().create(teamId, a);
      await store().archive(teamId, a.id);
      await store().archive(teamId, a.id);
      expect((await store().find(teamId, a.id))?.archived).toBe(true);
      await store().restore(teamId, a.id);
      await store().restore(teamId, a.id);
      expect((await store().find(teamId, a.id))?.archived).toBe(false);
    });

    it("updates every editable field in place, keeping the id and the active state", async () => {
      const created = match(teamId, { kitId, kickoffAt: Date.UTC(2026, 11, 20, 15, 0), round: 3 });
      await store().create(teamId, created);
      const edited = match(teamId, {
        id: created.id,
        opponent: "Sevilla",
        isHome: false,
        kitId: null,
        date: "2026-12-27",
        kickoffAt: null,
        round: null,
        competition: "Copa",
        format: { ...FORMAT_PRESETS.F7, periodMinutes: 20 },
      });
      await store().update(teamId, edited);
      expect(await store().find(teamId, created.id)).toEqual({ match: edited, archived: false });
      expect(await active()).toHaveLength(1);
    });

    it("keeps an archived match archived when it is updated", async () => {
      const a = match(teamId);
      await store().create(teamId, a);
      await store().archive(teamId, a.id);
      await store().update(teamId, match(teamId, { id: a.id, opponent: "Renamed" }));
      const found = await store().find(teamId, a.id);
      expect(found?.archived).toBe(true);
      expect(found?.match.opponent).toBe("Renamed");
    });

    it("isolates teams: another team cannot find, list, update, archive or restore a match (S10.5)", async () => {
      const a = match(teamId);
      await store().create(teamId, a);
      expect(await store().find(otherTeamId, a.id)).toBeNull();
      expect(await active(otherTeamId)).toEqual([]);
      await expect(store().update(otherTeamId, { ...a, teamId: otherTeamId, opponent: "Hacked" })).rejects.toThrow();
      await expect(store().archive(otherTeamId, a.id)).rejects.toThrow();
      await expect(store().restore(otherTeamId, a.id)).rejects.toThrow();
      expect(await store().find(teamId, a.id)).toEqual({ match: a, archived: false });
    });

    it("throws when updating, archiving or restoring an unknown match", async () => {
      const ghost = match(teamId);
      await expect(store().update(teamId, ghost)).rejects.toThrow();
      await expect(store().archive(teamId, ghost.id)).rejects.toThrow();
      await expect(store().restore(teamId, ghost.id)).rejects.toThrow();
      expect(await store().find(teamId, ghost.id)).toBeNull();
    });

    it("refuses to create a second match with an existing id", async () => {
      const a = match(teamId);
      await store().create(teamId, a);
      await expect(store().create(teamId, { ...a, opponent: "Other" })).rejects.toThrow();
      expect((await store().find(teamId, a.id))?.match.opponent).toBe("Betis");
    });

    it("allows two matches against the same opponent on the same date (S2.4)", async () => {
      await store().create(teamId, match(teamId));
      await store().create(teamId, match(teamId));
      expect(await active()).toHaveLength(2);
    });

    it("still resolves the kit reference after the kit is archived (S3.4)", async () => {
      const a = match(teamId, { kitId });
      await store().create(teamId, a);
      await subject.archiveKit(teamId, kitId);
      expect((await store().find(teamId, a.id))?.match.kitId).toBe(kitId);
      expect((await active())[0]?.kitId).toBe(kitId);
    });

    it("exposes no delete operation (R8)", () => {
      expect(Object.keys(store()).sort()).toEqual(["archive", "create", "find", "list", "restore", "update"]);
    });
  });
}
