import type { MatchId } from "@/domain/match";
import { describeEventStoreContract } from "@/application/match/event-store.contract";
import { createInMemoryEventStore } from "@/infrastructure/memory/in-memory-event-store";

describeEventStoreContract("in-memory event store", async () => ({
  store: createInMemoryEventStore(),
  matchIds: ["match-1" as MatchId, "match-2" as MatchId],
  unknownMatchId: "unknown" as MatchId,
}));
