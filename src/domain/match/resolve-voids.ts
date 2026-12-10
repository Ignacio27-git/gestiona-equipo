import { isVoidable, type RecordedEvent } from "@/domain/match/events";
import type { MatchWarning } from "@/domain/match/warnings";

/**
 * Internal stand-in for a voided `period-ended`: at the same instant and
 * sequence it moves a running or paused clock to PAUSED (undo of a period end).
 */
export interface PeriodReopened {
  readonly id: string;
  readonly at: number;
  readonly sequence: number;
  readonly type: "period-reopened";
}

/** An event that takes part in the fold: voids are consumed, voided period ends are reopened. */
export type ActiveEvent = Exclude<RecordedEvent, { readonly type: "void" }> | PeriodReopened;

export interface ResolvedLog {
  readonly events: readonly ActiveEvent[];
  readonly warnings: readonly MatchWarning[];
}

/** Ascending `at`, ties by ascending `sequence`; input array order is irrelevant. */
export function canonicalOrder(log: readonly RecordedEvent[]): RecordedEvent[] {
  return [...log].sort((a, b) => a.at - b.at || a.sequence - b.sequence);
}

/** A void is usable only on an earlier, voidable event; this keeps void chains acyclic. */
function isUsableVoid(event: RecordedEvent & { readonly type: "void" }, byId: ReadonlyMap<string, RecordedEvent>): boolean {
  const target = byId.get(event.targetId);
  return target !== undefined && isVoidable(target.type) && target.sequence < event.sequence;
}

/**
 * Resolves void chains. An event is active iff no active, usable void targets
 * it, so void-of-void reactivates and several voids on one target OR together.
 * Voids are applied by descending sequence: a void always targets a lower
 * sequence, so a void's own state is settled before it acts on its target.
 * Unusable voids are ignored and reported as `void-ignored` (canonical order).
 */
export function resolveVoids(log: readonly RecordedEvent[]): ResolvedLog {
  const ordered = canonicalOrder(log);
  const byId = new Map(ordered.map((event) => [event.id, event]));
  const warnings: MatchWarning[] = [];
  const usable = new Set<string>();
  for (const event of ordered) {
    if (event.type !== "void") continue;
    if (isUsableVoid(event, byId)) usable.add(event.id);
    else warnings.push({ code: "void-ignored", eventId: event.id });
  }

  const voided = new Set<string>();
  const bySequenceDescending = [...ordered].sort((a, b) => b.sequence - a.sequence);
  for (const event of bySequenceDescending) {
    if (event.type === "void" && usable.has(event.id) && !voided.has(event.id)) voided.add(event.targetId);
  }

  const events: ActiveEvent[] = [];
  for (const event of ordered) {
    if (event.type === "void") continue;
    if (!voided.has(event.id)) events.push(event);
    else if (event.type === "period-ended") {
      events.push({ id: event.id, at: event.at, sequence: event.sequence, type: "period-reopened" });
    }
  }
  return { events, warnings };
}
