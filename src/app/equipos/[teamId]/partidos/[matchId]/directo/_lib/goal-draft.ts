import { parseMinute } from "@/app/equipos/[teamId]/partidos/[matchId]/directo/_lib/late-substitution-draft";
import type { PreviewDraft } from "@/app/equipos/[teamId]/partidos/[matchId]/directo/_lib/substitution-preview";
import type { PlayerId } from "@/domain/player";

/** Whether the scorer picker of a live goal is showing. */
export interface ScorerPickerState {
  readonly open: boolean;
}

export type ScorerPickerAction = { readonly type: "open" } | { readonly type: "close" };

export function scorerPicker(state: ScorerPickerState, action: ScorerPickerAction): ScorerPickerState {
  if (action.type === "open") return state.open ? state : { open: true };
  return state.open ? { open: false } : state;
}

export type GoalSide = "ours" | "rival";

/** A forgotten goal entered afterwards: whose, who scored (ours only), and the period and typed minute. */
export interface LateGoalState {
  readonly side: GoalSide;
  readonly scorer: PlayerId | null;
  /** The rival put the ball in their own net: no scorer of ours. */
  readonly ownGoal: boolean;
  readonly period: number;
  readonly minute: string;
}

export type LateGoalAction =
  | { readonly type: "side"; readonly side: GoalSide }
  | { readonly type: "scorer"; readonly playerId: PlayerId }
  | { readonly type: "own-goal" }
  | { readonly type: "period"; readonly period: number }
  | { readonly type: "minute"; readonly text: string }
  | { readonly type: "reset" };

export const EMPTY_LATE_GOAL: LateGoalState = { side: "ours", scorer: null, ownGoal: false, period: 1, minute: "" };

export function lateGoalDraft(state: LateGoalState, action: LateGoalAction): LateGoalState {
  switch (action.type) {
    case "side":
      return { ...state, side: action.side, scorer: null, ownGoal: false };
    case "scorer":
      return { ...state, scorer: action.playerId, ownGoal: false };
    case "own-goal":
      return { ...state, scorer: null, ownGoal: true };
    case "period":
      return { ...state, period: action.period };
    case "minute":
      return { ...state, minute: action.text };
    case "reset":
      return EMPTY_LATE_GOAL;
  }
}

export function lateGoalReady(state: LateGoalState, periods: number): boolean {
  return lateGoalEvent(state, periods) !== null;
}

/** The goal body this draft would record, or null while it is incomplete. */
export function lateGoalEvent(state: LateGoalState, periods: number): Extract<PreviewDraft, { type: "goal-scored" | "opponent-goal-scored" }> | null {
  const minute = parseMinute(state.minute);
  if (minute === null || !Number.isInteger(state.period) || state.period < 1 || state.period > periods) return null;
  const when = { period: state.period, minute };
  if (state.side === "rival") return { type: "opponent-goal-scored", minute: when };
  if (state.ownGoal) return { type: "goal-scored", opponentOwnGoal: true, minute: when };
  if (state.scorer === null) return null;
  return { type: "goal-scored", scorer: state.scorer, minute: when };
}
