import type { FormationId, LineupSlot, SlotId } from "@/domain/formation";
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
/** Manually entered time: 1-based period and 1-based minute of played (running) time within it. */
export interface ManualMinute {
  readonly period: number;
  readonly minute: number;
}

/** Goal-flavoured name of {@link ManualMinute}, kept for the existing goal API. */
export type GoalMinute = ManualMinute;

export type MatchEvent = EventBase &
  (
    | {
        readonly type: "lineup-set";
        readonly starters: readonly PlayerId[];
        readonly bench: readonly PlayerId[];
        /** Optional pair (present together or absent together): the formation and who stands in each slot. */
        readonly formationId?: FormationId;
        readonly slots?: readonly LineupSlot[];
      }
    | { readonly type: "bench-player-added" | "bench-player-removed"; readonly playerId: PlayerId }
    | { readonly type: "period-started" | "clock-paused" | "clock-resumed" | "period-ended" }
    | { readonly type: "substitution"; readonly outPlayerId: PlayerId; readonly inPlayerId: PlayerId }
    | { readonly type: "void"; readonly targetId: EventId }
    | {
        /** Our team's goal: exactly one of `scorer` or `opponentOwnGoal: true` (D-34). */
        readonly type: "goal-scored";
        readonly scorer?: PlayerId;
        readonly opponentOwnGoal?: boolean;
        readonly minute?: GoalMinute;
      }
    | { readonly type: "opponent-goal-scored"; readonly minute?: GoalMinute }
    | {
        /** A forgotten substitution entered afterwards: it lands at `minute` of played time, never at `at`. */
        readonly type: "late-substitution";
        readonly outPlayerId: PlayerId;
        readonly inPlayerId: PlayerId;
        readonly minute: ManualMinute;
      }
    | {
        /** Tactical: the formation changes after kickoff; `slots` is the full new layout in formation slot order. */
        readonly type: "formation-changed";
        readonly formationId: FormationId;
        readonly slots: readonly LineupSlot[];
      }
    | {
        /** Tactical: two on-field players trade slots (any two, goalkeeper included). */
        readonly type: "positions-swapped";
        readonly firstPlayerId: PlayerId;
        readonly secondPlayerId: PlayerId;
      }
    | {
        /** Tactical: one on-field player moves to a free slot. */
        readonly type: "player-moved";
        readonly playerId: PlayerId;
        readonly slotId: SlotId;
      }
  );

export type MatchEventType = MatchEvent["type"];

const EVENT_TYPE_SET = {
  "lineup-set": true,
  "bench-player-added": true,
  "bench-player-removed": true,
  "period-started": true,
  "clock-paused": true,
  "clock-resumed": true,
  "period-ended": true,
  substitution: true,
  void: true,
  "goal-scored": true,
  "opponent-goal-scored": true,
  "late-substitution": true,
  "formation-changed": true,
  "positions-swapped": true,
  "player-moved": true,
} as const satisfies Record<MatchEventType, true>;

/** Every event type this code understands; the compiler keeps it in step with the {@link MatchEvent} union. */
export const MATCH_EVENT_TYPES: readonly MatchEventType[] = Object.keys(EVENT_TYPE_SET) as MatchEventType[];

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
  "goal-scored",
  "opponent-goal-scored",
  "late-substitution",
  "formation-changed",
  "positions-swapped",
  "player-moved",
];

/** Event types the console lists for correction (void / restore); a subset of {@link VOIDABLE_TYPES}. */
export const CORRECTABLE_TYPES: readonly MatchEventType[] = [
  "goal-scored",
  "opponent-goal-scored",
  "substitution",
  "late-substitution",
  "formation-changed",
  "positions-swapped",
  "player-moved",
];

export function isVoidable(type: MatchEventType): boolean {
  return VOIDABLE_TYPES.includes(type);
}

/** Compile-time exhaustiveness guard for switches over `MatchEvent["type"]`. */
export function assertNever(value: never): never {
  throw new Error(`Unexpected value: ${JSON.stringify(value)}`);
}

/** Rebuilds a JSON value with object keys sorted at every depth; array order is kept. */
function sortKeys(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortKeys);
  if (typeof value === "object" && value !== null) {
    return Object.fromEntries(
      Object.entries(value)
        .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
        .map(([key, nested]) => [key, sortKeys(nested)]),
    );
  }
  return value;
}

/** Canonical JSON of the event without its store-assigned sequence: key order is irrelevant at any depth. */
function contentKey(event: MatchEvent | RecordedEvent): string {
  const content = Object.fromEntries(Object.entries(event).filter(([key]) => key !== "sequence"));
  return JSON.stringify(sortKeys(content));
}

/** True when two events say exactly the same thing; used to tell a retry from a clash on the same id. */
export function sameEventContent(a: MatchEvent | RecordedEvent, b: MatchEvent | RecordedEvent): boolean {
  return contentKey(a) === contentKey(b);
}
