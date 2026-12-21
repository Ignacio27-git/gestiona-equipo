import type { MatchId } from "@/domain/match";

import { describeEventStoreContract } from "./event-store.contract";
import { describeLocalEventLogContract } from "./local-log.contract";
import { createVolatileLocalEventLog } from "./volatile-local-log";

const matchIds = ["match-1" as MatchId, "match-2" as MatchId] as const;

describeEventStoreContract("volatile local event log", async () => ({
  store: createVolatileLocalEventLog(),
  matchIds,
  unknownMatchId: "unknown" as MatchId,
}));

describeLocalEventLogContract("volatile local event log", async () => ({ log: createVolatileLocalEventLog(), matchIds }));
