import type { EventId } from "@/domain/match/events";
import type { TacticIgnoredReason } from "@/domain/match/slots";

/**
 * Non-blocking findings of a projection. Every warning names the event that
 * caused it and the event is applied best-effort where the semantics define it.
 */
export type MatchWarning = { readonly eventId: EventId } & (
  | {
      readonly code:
        | "reentry"
        | "out-not-on-field"
        | "in-already-on-field"
        | "in-not-called-up"
        | "bench-player-on-field"
        | "lineup-after-start"
        | "period-state"
        | "void-ignored"
        | "goal-before-start"
        | "goal-ignored"
        | "clock-not-running"
        | "scorer-not-on-field"
        | "manual-minute-ignored"
        | "unknown-event-ignored";
    }
  | { readonly code: "tactic-ignored"; readonly reason: TacticIgnoredReason }
  | { readonly code: "max-substitutions"; readonly max: number; readonly count: number }
  | { readonly code: "too-many-on-field" | "starters-count"; readonly expected: number; readonly actual: number }
  | { readonly code: "period-over-duration"; readonly period: number; readonly limitSeconds: number }
  | { readonly code: "period-count"; readonly period: number; readonly max: number }
  | {
      readonly code: "late-substitution-clamped";
      readonly period: number;
      readonly minute: number;
      readonly playedSeconds: number;
    }
  | { readonly code: "late-substitution-period"; readonly period: number; readonly max: number }
  | {
      readonly code: "manual-minute-period";
      readonly period: number;
      readonly currentPeriod: number;
      readonly max: number;
    }
);

export type MatchWarningCode = MatchWarning["code"];
