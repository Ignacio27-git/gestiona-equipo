// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { describeGuestStoreContract } from "@/application/match/guest-store.contract";
import { createGuest } from "@/domain/player";
import { createMatchGuestStore } from "@/infrastructure/supabase/match-guest-store";

import { admin, cleanup, createCoach, createMatch, createTeamFor, type Coach } from "./support";

let coach: Promise<Coach>;
let stranger: Promise<Coach>;

beforeAll(async () => {
  coach = createCoach("guest-coach");
  stranger = createCoach("guest-stranger");
  await Promise.all([coach, stranger]);
});

afterAll(cleanup);

describeGuestStoreContract("supabase guest store", async () => {
  const { client, userId } = await coach;
  return {
    guests: createMatchGuestStore(client),
    // Without a team: a new team the same coach belongs to, so the suite can tell teams apart.
    seedMatch: async (inTeam) => {
      const owner = inTeam ?? (await createTeamFor(userId, "guest-extra"));
      return { teamId: owner, matchId: await createMatch(owner) };
    },
  };
});

describe("supabase guest store under RLS", () => {
  it("refuses a guest on a match of another team and lists nothing of it", async () => {
    const owner = await coach;
    const matchId = await createMatch(owner.teamId);
    const store = createMatchGuestStore(owner.client);
    const outsider = createMatchGuestStore((await stranger).client);
    const guest = createGuest({ id: crypto.randomUUID(), name: "Pablo", matchId, shirtNumber: 12 });
    if (!guest.ok) throw new Error("fixture invalid");
    await store.add(owner.teamId, guest.value);

    await expect(outsider.add(owner.teamId, { ...guest.value, id: crypto.randomUUID() })).rejects.toThrow("Could not save the guest");
    expect(await outsider.list(owner.teamId, matchId)).toEqual([]);
    expect(await store.list(owner.teamId, matchId)).toEqual([guest.value]);
  });

  it("never lets a signed-in member edit a guest, whatever the adapter offers (delete is covered by pgTAP)", async () => {
    const owner = await coach;
    const matchId = await createMatch(owner.teamId);
    const store = createMatchGuestStore(owner.client);
    const guest = createGuest({ id: crypto.randomUUID(), name: "Pablo", matchId });
    if (!guest.ok) throw new Error("fixture invalid");
    await store.add(owner.teamId, guest.value);

    const updated = await owner.client.from("match_guests").update({ name: "Edited" }).eq("id", guest.value.id);

    expect(updated.error?.code).toBe("42501");
    const stored = await admin.from("match_guests").select("name").eq("id", guest.value.id).single();
    expect(stored.data).toEqual({ name: "Pablo" });
  });
});
