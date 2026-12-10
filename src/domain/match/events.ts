import type { PlayerId } from "@/domain/player";

/** Caller-generated opaque id, unique inside one match. */
export type EventId = string;

interface EventBase {
  readonly id: EventId;
  /** Epoch milliseconds (safe integer), supplied as data: the domain has no clock (D-04). */
  readonly at: number;
}

/**
 * Closed union of everything that can happen in a match. Consumers switch on
 * `type` and end with `assertNever`, so adding a member (e.g. step 1.9's
 * manual substitution) makes the compiler flag every reducer.
 */
export type MatchEvent = EventBase &
  (
    | { readonly type: "lineup-set"; readonly starters: readonly PlayerId[]; readonly bench: readonly PlayerId[] }
    | { readonly type: "bench-player-added" | "bench-player-removed"; readonly playerId: PlayerId }
    | { readonly type: "period-started" | "clock-paused" | "clock-resumed" | "period-ended" }
    | { readonly type: "substitution"; readonly outPlayerId: PlayerId; readonly inPlayerId: PlayerId }
    | { readonly type: "void"; readonly targetId: EventId }
  );

export type MatchEventType = MatchEvent["type"];

/** A stored event: `sequence` is assigned by the store, per match, starting at 1. */
export type RecordedEvent = MatchEvent & { readonly sequence: number };

/**
 * Event types a `void` may target. Lineup, period start and bench changes are
 * corrected by emitting the inverse or a new event instead.
 */
export const VOIDABLE_TYPES: readonly MatchEventType[] = [
  "substitution",
  "clock-paused",
  "clock-resumed",
  "period-ended",
  "void",
];

export function isVoidable(type: MatchEventType): boolean {
  return VOIDABLE_TYPES.includes(type);
}

/** Compile-time exhaustiveness guard for switches over `MatchEvent["type"]`. */
export function assertNever(value: never): never {
  throw new Error(`Unexpected value: ${JSON.stringify(value)}`);
}
