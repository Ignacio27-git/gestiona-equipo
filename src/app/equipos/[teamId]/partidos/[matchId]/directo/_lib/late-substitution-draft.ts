import type { PreviewDraft } from "@/app/equipos/[teamId]/partidos/[matchId]/directo/_lib/substitution-preview";
import type { PlayerId } from "@/domain/player";

/** Whole minute >= 1 typed in a text field; anything else (empty, zero, decimals, exponents, huge) is not a minute. */
export function parseMinute(text: string): number | null {
  const trimmed = text.trim();
  if (!/^[0-9]{1,6}$/.test(trimmed)) return null;
  const minute = Number(trimmed);
  return minute >= 1 ? minute : null;
}

/** A forgotten substitution being entered afterwards: the pair, the period and the (typed) minute of played time. */
export interface LateSubstitutionState {
  readonly out: PlayerId | null;
  readonly in: PlayerId | null;
  readonly period: number;
  /** Text of the minute field: validated only when the draft is read. */
  readonly minute: string;
}

export type LateSubstitutionAction =
  | { readonly type: "out"; readonly playerId: PlayerId | null }
  | { readonly type: "in"; readonly playerId: PlayerId | null }
  | { readonly type: "period"; readonly period: number }
  | { readonly type: "minute"; readonly text: string }
  | { readonly type: "reset" };

export const EMPTY_LATE_SUBSTITUTION: LateSubstitutionState = { out: null, in: null, period: 1, minute: "" };

export function lateSubstitutionDraft(state: LateSubstitutionState, action: LateSubstitutionAction): LateSubstitutionState {
  switch (action.type) {
    case "out":
      return { ...state, out: action.playerId };
    case "in":
      return { ...state, in: action.playerId };
    case "period":
      return { ...state, period: action.period };
    case "minute":
      return { ...state, minute: action.text };
    case "reset":
      return EMPTY_LATE_SUBSTITUTION;
  }
}

/** The completeness gate of the confirm bar: two different players, a period of the format and a whole minute. */
export function lateSubstitutionReady(state: LateSubstitutionState, periods: number): boolean {
  return lateSubstitutionEvent(state, periods) !== null;
}

/** The event body this draft would record, or null while it is incomplete. */
export function lateSubstitutionEvent(state: LateSubstitutionState, periods: number): Extract<PreviewDraft, { type: "late-substitution" }> | null {
  const minute = parseMinute(state.minute);
  if (state.out === null || state.in === null || state.out === state.in || minute === null) return null;
  if (!Number.isInteger(state.period) || state.period < 1 || state.period > periods) return null;
  return { type: "late-substitution", outPlayerId: state.out, inPlayerId: state.in, minute: { period: state.period, minute } };
}
