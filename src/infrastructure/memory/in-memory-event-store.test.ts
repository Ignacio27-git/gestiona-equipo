import { describeEventStoreContract } from "@/application/match/event-store.contract";
import { createInMemoryEventStore } from "@/infrastructure/memory/in-memory-event-store";

describeEventStoreContract("in-memory event store", createInMemoryEventStore);
