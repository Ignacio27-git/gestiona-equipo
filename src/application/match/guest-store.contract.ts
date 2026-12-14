import { beforeEach, describe, expect, it } from "vitest";

import { createGuest, type GuestPlayer } from "@/domain/player";

import type { MatchGuestStore } from "./live-ports";

/**
 * A fresh, empty subject: `seedMatch` creates a match the store can attach guests to, in the given team or, when
 * none is given, in a new team.
 */
export interface GuestSubject {
  readonly guests: MatchGuestStore;
  seedMatch(teamId?: string): Promise<{ teamId: string; matchId: string }>;
}

let counter = 0;
/** Unique, uuid-shaped ids so the same suite can run against a real database. */
const id = (): string => `20000000-0000-4000-8000-${String(++counter).padStart(12, "0")}`;

function guest(matchId: string, extra: { name?: string; shirtNumber?: number } = {}): GuestPlayer {
  const result = createGuest({ id: id(), name: "Pablo", matchId, ...extra });
  if (!result.ok) throw new Error(`fixture invalid: ${JSON.stringify(result.error)}`);
  return result.value;
}

/**
 * Behavior every MatchGuestStore adapter must show: guests round-trip with or without a shirt number, are scoped
 * to their match and team, come back in the order they were added, are never handed out by reference, and the
 * store has no way to edit or remove one (guests are fixed at the lineup, state decision 9).
 */
export function describeGuestStoreContract(name: string, createSubject: () => Promise<GuestSubject>): void {
  describe(`${name} implements the match guest store contract`, () => {
    let subject: GuestSubject;
    let teamId: string;
    let matchId: string;

    beforeEach(async () => {
      subject = await createSubject();
      ({ teamId, matchId } = await subject.seedMatch());
    });

    it("round-trips a guest with a shirt number", async () => {
      const pablo = guest(matchId, { shirtNumber: 12 });
      await subject.guests.add(teamId, pablo);
      expect(await subject.guests.list(teamId, matchId)).toEqual([pablo]);
    });

    it("round-trips a guest without a shirt number", async () => {
      const lola = guest(matchId, { name: "Lola" });
      await subject.guests.add(teamId, lola);
      const [stored] = await subject.guests.list(teamId, matchId);
      expect(stored).toEqual(lola);
      expect(stored).not.toHaveProperty("shirtNumber");
    });

    it("lists guests in the order they were added", async () => {
      const first = guest(matchId, { name: "Ana" });
      const second = guest(matchId, { name: "Bea", shirtNumber: 3 });
      const third = guest(matchId, { name: "Cris" });
      for (const added of [first, second, third]) await subject.guests.add(teamId, added);
      expect((await subject.guests.list(teamId, matchId)).map((g) => g.name)).toEqual(["Ana", "Bea", "Cris"]);
    });

    it("lists nothing for a match without guests", async () => {
      await subject.guests.add(teamId, guest(matchId));
      const other = await subject.seedMatch();
      expect(await subject.guests.list(other.teamId, other.matchId)).toEqual([]);
    });

    it("scopes guests to their match (S2.3)", async () => {
      const sibling = await subject.seedMatch(teamId);
      const pablo = guest(matchId);
      const marta = guest(sibling.matchId, { name: "Marta" });
      await subject.guests.add(teamId, pablo);
      await subject.guests.add(teamId, marta);

      expect(sibling.teamId).toBe(teamId);
      expect(await subject.guests.list(teamId, matchId)).toEqual([pablo]);
      expect(await subject.guests.list(teamId, sibling.matchId)).toEqual([marta]);
    });

    it("does not answer for a match under another team", async () => {
      const other = await subject.seedMatch();
      await subject.guests.add(teamId, guest(matchId));
      expect(await subject.guests.list(other.teamId, matchId)).toEqual([]);
    });

    it("rejects a guest id that is already stored", async () => {
      const pablo = guest(matchId);
      await subject.guests.add(teamId, pablo);
      await expect(subject.guests.add(teamId, { ...pablo, name: "Other" })).rejects.toThrow();
      expect(await subject.guests.list(teamId, matchId)).toEqual([pablo]);
    });

    it("hands out copies: changing a result never changes the store", async () => {
      const pablo = guest(matchId, { shirtNumber: 12 });
      await subject.guests.add(teamId, pablo);
      const listed = await subject.guests.list(teamId, matchId);
      (listed[0] as { name: string }).name = "Changed";
      listed.pop();
      expect(await subject.guests.list(teamId, matchId)).toEqual([pablo]);
    });

    it("exposes no way to edit or remove a guest", () => {
      expect(Object.keys(subject.guests).sort()).toEqual(["add", "list"]);
    });
  });
}
