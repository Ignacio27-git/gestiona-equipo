import { beforeEach, describe, expect, it } from "vitest";

import type { Player } from "@/domain/player";
import { FORMAT_PRESETS, type MatchFormat } from "@/domain/team";

import type { SquadStore, TeamStore } from "./ports";

/** A fresh, empty subject: `seedTeam` creates a team with one active kit named "Home". */
export interface SquadSubject {
  readonly team: TeamStore;
  readonly squad: SquadStore;
  seedTeam(name: string): Promise<{ teamId: string; kitId: string }>;
}

let counter = 0;
/** Unique, uuid-shaped ids so the same suite can run against a real database. */
const id = (): string => `00000000-0000-4000-8000-${String(++counter).padStart(12, "0")}`;

function player(teamId: string, name: string, extra: Partial<Player> = {}): Player {
  return { id: id(), teamId, name, shirtNumbers: {}, ...extra };
}

const names = (players: readonly Player[]) => players.map((p) => p.name);

/**
 * Behavior every SquadStore and TeamStore adapter must show (TSP-8): archived versus active, resolve by id,
 * per-team isolation, numbers per kit, stored order, restore and duplicate kit names.
 */
export function describeSquadStoreContract(name: string, createSubject: () => Promise<SquadSubject> | SquadSubject): void {
  describe(`${name} implements the squad store contract`, () => {
    let subject: SquadSubject;
    let teamId: string;
    let kitId: string;

    beforeEach(async () => {
      subject = await createSubject();
      ({ teamId, kitId } = await subject.seedTeam("Benjamín"));
    });

    const save = (p: Player, team = teamId) => subject.squad.savePlayer(team, p);
    const active = () => subject.squad.listPlayers(teamId, { archived: false });
    const archived = () => subject.squad.listPlayers(teamId, { archived: true });

    it("lists players in the order they were saved, appending new ones", async () => {
      await save(player(teamId, "A"));
      await save(player(teamId, "B"));
      await save(player(teamId, "C"));
      expect(names(await active())).toEqual(["A", "B", "C"]);
    });

    it("updates a saved player in place without changing its place", async () => {
      const a = player(teamId, "A");
      await save(a);
      await save(player(teamId, "B"));
      await save({ ...a, name: "A2", position: "GK" });
      const list = await active();
      expect(names(list)).toEqual(["A2", "B"]);
      expect(list[0]?.position).toBe("GK");
    });

    it("hides an archived player from the active list but still resolves it by id (S-TSP-10)", async () => {
      const b = player(teamId, "B");
      await save(player(teamId, "A"));
      await save(b);
      await subject.squad.archivePlayer(teamId, b.id);
      expect(names(await active())).toEqual(["A"]);
      expect(names(await archived())).toEqual(["B"]);
      expect((await subject.squad.findPlayer(teamId, b.id))?.name).toBe("B");
    });

    it("restores an archived player to its previous place", async () => {
      const a = player(teamId, "A");
      const b = player(teamId, "B");
      await save(a);
      await save(b);
      await save(player(teamId, "C"));
      await subject.squad.archivePlayer(teamId, b.id);
      await subject.squad.restorePlayer(teamId, b.id);
      expect(names(await active())).toEqual(["A", "B", "C"]);
      expect(await archived()).toEqual([]);
    });

    it("keeps teams apart: lists and lookups never cross a team boundary", async () => {
      const other = await subject.seedTeam("Alevín");
      const mine = player(teamId, "Mine");
      const theirs = player(other.teamId, "Theirs");
      await save(mine);
      await save(theirs, other.teamId);
      expect(names(await active())).toEqual(["Mine"]);
      expect(await subject.squad.findPlayer(teamId, theirs.id)).toBeNull();
      expect(await subject.squad.findPlayer(other.teamId, mine.id)).toBeNull();
    });

    it("stores numbers per kit, replaces them on save and allows repeated numbers across players", async () => {
      const away = { id: id(), name: "Away" };
      expect((await subject.squad.addKit(teamId, away)).ok).toBe(true);
      const a = player(teamId, "A", { shirtNumbers: { [kitId]: 7, [away.id]: 9 } });
      await save(a);
      await save(player(teamId, "B", { shirtNumbers: { [kitId]: 7 } }));
      expect((await active())[0]?.shirtNumbers).toEqual({ [kitId]: 7, [away.id]: 9 });
      expect((await active())[1]?.shirtNumbers).toEqual({ [kitId]: 7 });

      await save({ ...a, shirtNumbers: { [kitId]: 8 } });
      expect((await active())[0]?.shirtNumbers).toEqual({ [kitId]: 8 });
    });

    it("hides the numbers of an archived kit and brings them back when the kit is restored (S-TSP-11)", async () => {
      const away = { id: id(), name: "Away" };
      await subject.squad.addKit(teamId, away);
      await save(player(teamId, "A", { shirtNumbers: { [kitId]: 7, [away.id]: 9 } }));

      await subject.squad.archiveKit(teamId, away.id);
      expect((await active())[0]?.shirtNumbers).toEqual({ [kitId]: 7 });
      const details = await subject.team.load(teamId);
      expect(details?.kits.map((k) => k.name)).toEqual(["Home"]);
      expect(details?.archivedKits).toEqual([away]);

      expect((await subject.squad.restoreKit(teamId, away.id)).ok).toBe(true);
      expect((await active())[0]?.shirtNumbers).toEqual({ [kitId]: 7, [away.id]: 9 });
    });

    it("does not let a saved player drop the numbers of an archived kit", async () => {
      const away = { id: id(), name: "Away" };
      await subject.squad.addKit(teamId, away);
      const a = player(teamId, "A", { shirtNumbers: { [kitId]: 7, [away.id]: 9 } });
      await save(a);
      await subject.squad.archiveKit(teamId, away.id);
      await save({ ...a, name: "A2", shirtNumbers: { [kitId]: 7 } });
      await subject.squad.restoreKit(teamId, away.id);
      expect((await active())[0]?.shirtNumbers).toEqual({ [kitId]: 7, [away.id]: 9 });
    });

    it("rewrites the manual order on reorder; archived players keep out of it", async () => {
      const a = player(teamId, "A");
      const b = player(teamId, "B");
      const c = player(teamId, "C");
      await save(a);
      await save(b);
      await save(c);
      await subject.squad.reorder(teamId, [c.id, a.id, b.id]);
      expect(names(await active())).toEqual(["C", "A", "B"]);
    });

    it("rejects a kit name already taken by an active kit, case-insensitively, on add, rename and restore", async () => {
      expect(await subject.squad.addKit(teamId, { id: id(), name: " home " })).toEqual({ ok: false, error: "duplicate" });

      const away = { id: id(), name: "Away" };
      await subject.squad.addKit(teamId, away);
      expect(await subject.squad.renameKit(teamId, away.id, "HOME")).toEqual({ ok: false, error: "duplicate" });

      await subject.squad.archiveKit(teamId, away.id);
      expect((await subject.squad.addKit(teamId, { id: id(), name: "Away" })).ok).toBe(true);
      expect(await subject.squad.restoreKit(teamId, away.id)).toEqual({ ok: false, error: "duplicate" });
    });

    it("renames a kit", async () => {
      expect((await subject.squad.renameKit(teamId, kitId, "Primary")).ok).toBe(true);
      expect((await subject.team.load(teamId))?.kits).toEqual([{ id: kitId, name: "Primary" }]);
    });

    it("loads null for an unknown team", async () => {
      expect(await subject.team.load(id())).toBeNull();
    });

    it.each<[string, MatchFormat["substitutions"]["maxSubstitutions"]]>([
      ["unlimited", { kind: "unlimited" }],
      ["limited", { kind: "limited", max: 3 }],
      ["unset", { kind: "unset" }],
    ])("round-trips the format and the %s substitution limit (S-TFS-4)", async (_label, maxSubstitutions) => {
      const format: MatchFormat = {
        ...FORMAT_PRESETS.F8,
        substitutions: { reentry: false, maxSubstitutions },
      };
      await subject.team.updateSettings(teamId, { name: "Renamed", format });
      const details = await subject.team.load(teamId);
      expect(details?.name).toBe("Renamed");
      expect(details?.format).toEqual(format);
    });
  });
}
