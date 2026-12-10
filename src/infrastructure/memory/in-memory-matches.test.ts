import { describeMatchStoreContract } from "@/application/match/match-store.contract";

import { createInMemoryMatches } from "./in-memory-matches";
import { createInMemoryTeam } from "./in-memory-team";

describeMatchStoreContract("in-memory match store", () => {
  const memory = createInMemoryTeam();
  return {
    matches: createInMemoryMatches(),
    seedTeam: (name) => memory.seedTeam(name),
    archiveKit: async (teamId, kitId) => {
      await memory.squad.addKit(teamId, { id: "spare-kit", name: "Spare" });
      await memory.squad.archiveKit(teamId, kitId);
    },
  };
});
