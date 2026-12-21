import type { MatchId } from "@/domain/match";
import { describeEventStoreContract } from "@/application/match/event-store.contract";
import { describeLocalEventLogContract } from "@/application/match/local-log.contract";
import { createInMemoryLocalEventLog } from "@/infrastructure/memory/in-memory-local-event-log";

const matchIds = ["match-1" as MatchId, "match-2" as MatchId] as const;

describeEventStoreContract("in-memory local event log", async () => ({
  store: createInMemoryLocalEventLog(),
  matchIds,
  unknownMatchId: "unknown" as MatchId,
}));

describeLocalEventLogContract("in-memory local event log", async () => ({ log: createInMemoryLocalEventLog(), matchIds }));
