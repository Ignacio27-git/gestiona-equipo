import { isVoidable, MATCH_EVENT_TYPES, type EventId, type RecordedEvent } from "@/domain/match/events";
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

const KNOWN_TYPES: ReadonlySet<string> = new Set(MATCH_EVENT_TYPES);

/** Ascending `at`, ties by ascending `sequence`; input array order is irrelevant. */
export function canonicalOrder(log: readonly RecordedEvent[]): RecordedEvent[] {
  return [...log].sort((a, b) => a.at - b.at || a.sequence - b.sequence);
}

/** Follows void-of-void links from `targetId` down to the first event that is not a void. */
function chainEnd(targetId: string, byId: ReadonlyMap<string, RecordedEvent>): RecordedEvent | undefined {
  const seen = new Set<string>();
  let current = byId.get(targetId);
  while (current?.type === "void" && !seen.has(current.id)) {
    seen.add(current.id);
    current = byId.get(current.targetId);
  }
  return current?.type === "void" ? undefined : current;
}

function isBefore(a: RecordedEvent, b: RecordedEvent): boolean {
  return a.at < b.at || (a.at === b.at && a.sequence < b.sequence);
}

function lockedPeriodEndIn(
  ordered: readonly RecordedEvent[],
  byId: ReadonlyMap<string, RecordedEvent>,
  targetId: string,
  beforeSequence: number,
): RecordedEvent | undefined {
  const end = chainEnd(targetId, byId);
  if (end?.type !== "period-ended") return undefined;
  const lockedByNextPeriod = ordered.some(
    (event) => event.type === "period-started" && event.sequence < beforeSequence && isBefore(end, event),
  );
  return lockedByNextPeriod ? end : undefined;
}

/**
 * The `period-ended` whose activity a void aimed at `targetId` would change
 * (directly, or through a chain of voids) when a period already started after
 * it, among events stored before `beforeSequence`. Undoing it is not allowed.
 */
export function lockedPeriodEnd(
  log: readonly RecordedEvent[],
  targetId: string,
  beforeSequence = Number.POSITIVE_INFINITY,
): RecordedEvent | undefined {
  return lockedPeriodEndIn(log, new Map(log.map((event) => [event.id, event])), targetId, beforeSequence);
}

/**
 * A void is usable only on an earlier, voidable event (this keeps void chains
 * acyclic) and only when it does not toggle a period end that a later period
 * already started after.
 */
function isUsableVoid(
  event: RecordedEvent & { readonly type: "void" },
  ordered: readonly RecordedEvent[],
  byId: ReadonlyMap<string, RecordedEvent>,
): boolean {
  const target = byId.get(event.targetId);
  if (target === undefined || !isVoidable(target.type) || target.sequence >= event.sequence) return false;
  return lockedPeriodEndIn(ordered, byId, event.targetId, event.sequence) === undefined;
}

interface VoidResolution {
  readonly ordered: readonly RecordedEvent[];
  readonly warnings: readonly MatchWarning[];
  /** Voided event id -> the active, usable void that voids it (the latest one when several do). */
  readonly voidedBy: ReadonlyMap<EventId, EventId>;
}

function settleVoids(log: readonly RecordedEvent[]): VoidResolution {
  const ordered = canonicalOrder(log);
  const byId = new Map(ordered.map((event) => [event.id, event]));
  const warnings: MatchWarning[] = [];
  const usable = new Set<string>();
  for (const event of ordered) {
    if (event.type !== "void") continue;
    if (isUsableVoid(event, ordered, byId)) usable.add(event.id);
    else warnings.push({ code: "void-ignored", eventId: event.id });
  }

  const voidedBy = new Map<EventId, EventId>();
  const bySequenceDescending = [...ordered].sort((a, b) => b.sequence - a.sequence);
  for (const event of bySequenceDescending) {
    if (event.type !== "void" || !usable.has(event.id) || voidedBy.has(event.id)) continue;
    if (!voidedBy.has(event.targetId)) voidedBy.set(event.targetId, event.id);
  }
  return { ordered, warnings, voidedBy };
}

/**
 * Which active void currently voids each event: target id -> void id. A void
 * that is itself voided (void of void) or unusable does not appear, so the
 * console can offer "restore" by voiding the mapped void.
 */
export function activeVoidsByTarget(log: readonly RecordedEvent[]): ReadonlyMap<EventId, EventId> {
  return settleVoids(log).voidedBy;
}

/**
 * Resolves void chains. An event is active iff no active, usable void targets
 * it, so void-of-void reactivates and several voids on one target OR together.
 * Voids are applied by descending sequence: a void always targets a lower
 * sequence, so a void's own state is settled before it acts on its target.
 * Unusable voids are ignored and reported as `void-ignored` (canonical order). An event of a type this code does not
 * know (a log written by a newer version) is skipped and reported as `unknown-event-ignored`, so the fold never meets it.
 */
export function resolveVoids(log: readonly RecordedEvent[]): ResolvedLog {
  const { ordered, warnings: voidWarnings, voidedBy } = settleVoids(log);
  const warnings: MatchWarning[] = [...voidWarnings];
  const events: ActiveEvent[] = [];
  for (const event of ordered) {
    if (!KNOWN_TYPES.has(event.type)) {
      warnings.push({ code: "unknown-event-ignored", eventId: event.id });
      continue;
    }
    if (event.type === "void") continue;
    if (!voidedBy.has(event.id)) events.push(event);
    else if (event.type === "period-ended") {
      events.push({ id: event.id, at: event.at, sequence: event.sequence, type: "period-reopened" });
    }
  }
  return { events, warnings };
}
