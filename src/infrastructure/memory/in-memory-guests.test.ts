import { describeGuestStoreContract } from "@/application/match/guest-store.contract";

import { createInMemoryGuests } from "./in-memory-guests";

let seeded = 0;

describeGuestStoreContract("in-memory guest store", async () => ({
  guests: createInMemoryGuests(),
  seedMatch: async (teamId) => {
    seeded += 1;
    const suffix = String(seeded).padStart(12, "0");
    return { teamId: teamId ?? `a0000000-0000-4000-8000-${suffix}`, matchId: `b0000000-0000-4000-8000-${suffix}` };
  },
}));
