import { describe, expect, it } from "vitest";

import { createGuest, type GuestPlayer } from "@/domain/player";
import { fakeSupabase, type RecordedCall, type Reply } from "@/infrastructure/supabase/fake-client";
import { createMatchGuestStore } from "@/infrastructure/supabase/match-guest-store";

const TEAM = "a1a1a1a1-a1a1-4a1a-8a1a-a1a1a1a1a1a1";
const MATCH = "10000000-0000-4000-8000-000000000001";
const GUEST_ID = "91000000-0000-4000-8000-000000000001";

const row = { id: GUEST_ID, match_id: MATCH, name: "Pablo", shirt_number: 12 };

function build(extra: { name?: string; shirtNumber?: number } = {}): GuestPlayer {
  const result = createGuest({ id: GUEST_ID, name: "Pablo", matchId: MATCH, ...extra });
  if (!result.ok) throw new Error("fixture invalid");
  return result.value;
}

function store(respond: (call: RecordedCall) => Reply = () => ({ data: [], error: null })) {
  const fake = fakeSupabase(respond);
  return { guests: createMatchGuestStore(fake.client), calls: fake.calls };
}

describe("createMatchGuestStore.list", () => {
  it("reads the guests of the match under the team, oldest first, and maps them to guests", async () => {
    const { guests, calls } = store(() => ({ data: [row, { ...row, id: "92", name: "Lola", shirt_number: null }], error: null }));

    expect(await guests.list(TEAM, MATCH)).toEqual([build({ shirtNumber: 12 }), { id: "92", name: "Lola", matchId: MATCH }]);
    expect(calls[0]?.root).toEqual(["from", "match_guests"]);
    expect(calls[0]?.steps).toContainEqual(["eq", "team_id", TEAM]);
    expect(calls[0]?.steps).toContainEqual(["eq", "match_id", MATCH]);
    expect(calls[0]?.steps).toContainEqual(["order", "created_at", { ascending: true }]);
  });

  it("lists nothing when no row comes back", async () => {
    const { guests, calls } = store(() => ({ data: [], error: null }));

    expect(await guests.list(TEAM, MATCH)).toEqual([]);
    expect(calls).toHaveLength(1);
  });

  it("throws on a read error and on a malformed row without echoing backend text", async () => {
    await expect(store(() => ({ data: null, error: { message: "secret" } })).guests.list(TEAM, MATCH)).rejects.toThrow(
      "Could not load the guests",
    );
    await expect(store(() => ({ data: [{ ...row, name: "" }], error: null })).guests.list(TEAM, MATCH)).rejects.toThrow(
      "Malformed guest row",
    );
    await expect(store(() => ({ data: [{ ...row, shirt_number: 100 }], error: null })).guests.list(TEAM, MATCH)).rejects.toThrow(
      "Malformed guest row",
    );
  });
});

describe("createMatchGuestStore.add", () => {
  it("inserts the guest under the team and match with its shirt number", async () => {
    const { guests, calls } = store(() => ({ data: null, error: null }));

    await guests.add(TEAM, build({ shirtNumber: 12 }));

    expect(calls).toHaveLength(1);
    expect(calls[0]?.root).toEqual(["from", "match_guests"]);
    expect(calls[0]?.steps).toEqual([
      ["insert", { id: GUEST_ID, team_id: TEAM, match_id: MATCH, name: "Pablo", shirt_number: 12 }],
    ]);
  });

  it("stores a null shirt number when the guest has none", async () => {
    const { guests, calls } = store(() => ({ data: null, error: null }));

    await guests.add(TEAM, build());

    expect(calls[0]?.steps).toEqual([["insert", { id: GUEST_ID, team_id: TEAM, match_id: MATCH, name: "Pablo", shirt_number: null }]]);
  });

  it("throws on an insert error without echoing backend text", async () => {
    const { guests } = store(() => ({ data: null, error: { code: "23505", message: "secret" } }));

    await expect(guests.add(TEAM, build())).rejects.toThrow("Could not save the guest");
    await expect(guests.add(TEAM, build())).rejects.not.toThrow(/secret/);
  });
});

describe("createMatchGuestStore surface", () => {
  it("exposes only add and list: guests are never edited or removed", () => {
    expect(Object.keys(store().guests).sort()).toEqual(["add", "list"]);
  });
});
