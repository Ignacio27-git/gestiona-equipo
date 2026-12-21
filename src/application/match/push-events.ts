import type { Viewer } from "@/application/access/viewer";
import type { RecordedEvent } from "@/domain/match";

import type { LiveFailure, LiveResult } from "./live-ports";
import { recordLiveEventDetailed, type RecordedLog } from "./live-match";

/** A batch carries at most this many events: it stays well under the Server Action body limit (ES-1). */
export const MAX_PUSH_BATCH = 50;

/** Why the server will never accept an event as it is (ES-14). Everything but `claim-lost` stalls the queue. */
export type PermanentReason =
  | "invalid"
  | "duplicate"
  | "event-not-allowed"
  | "undo-not-allowed"
  | "match-started"
  | "not-found"
  | "forbidden"
  | "claim-lost";

/** Why an upload may simply be tried again later (ES-14); rows stay pending and the queue backs off. */
export type TransientReason = "unavailable" | "session-expired";

/** What happened to one event of a batch. `skipped` comes after the first rejected or transient event. */
export type PushOutcome =
  | { readonly eventId: string; readonly status: "stored" | "already-present"; readonly sequence: number }
  | { readonly eventId: string; readonly status: "rejected"; readonly reason: PermanentReason }
  | { readonly eventId: string; readonly status: "transient"; readonly reason: TransientReason }
  | { readonly eventId: string; readonly status: "skipped" };

export interface PushBatchResult {
  /** One outcome per input event, in input order. */
  readonly results: readonly PushOutcome[];
  /** The server log after the last accepted event of the batch; null when nothing was accepted. */
  readonly log: readonly RecordedEvent[] | null;
}

export type Classification =
  | { readonly class: "permanent"; readonly reason: PermanentReason }
  | { readonly class: "transient"; readonly reason: TransientReason };

/**
 * Settles ES-14. Permanent: every typed refusal (`invalid`, including the same id with other content as `duplicate`),
 * `claim-lost` among them. Transient: an unavailable store, an expired session and a call that threw on the way
 * (`thrown`, a network error on the client). Pure.
 */
export function classifyOutcome(failure: LiveFailure | { readonly kind: "thrown" }): Classification {
  switch (failure.kind) {
    case "unavailable":
    case "thrown":
      return { class: "transient", reason: "unavailable" };
    case "unauthenticated":
      return { class: "transient", reason: "session-expired" };
    case "invalid":
      return { class: "permanent", reason: failure.issues[0]?.code === "duplicate" ? "duplicate" : "invalid" };
    case "match-not-over":
      return { class: "permanent", reason: "invalid" };
    case "event-not-allowed":
    case "undo-not-allowed":
    case "match-started":
    case "not-found":
    case "forbidden":
    case "claim-lost":
      return { class: "permanent", reason: failure.kind };
  }
}

/** Failures about the whole request, not about one event: they fail the event and every one after it alike. */
function failsTheRest(classification: Classification): boolean {
  if (classification.class === "transient") return classification.reason === "session-expired";
  return classification.reason === "not-found" || classification.reason === "forbidden" || classification.reason === "claim-lost";
}

const idOf = (event: unknown): string =>
  typeof event === "object" && event !== null && typeof (event as { id?: unknown }).id === "string" ? (event as { id: string }).id : "";

function failed(eventId: string, classification: Classification): PushOutcome {
  return classification.class === "permanent"
    ? { eventId, status: "rejected", reason: classification.reason }
    : { eventId, status: "transient", reason: classification.reason };
}

interface PushInput {
  readonly teamId: unknown;
  readonly matchId: unknown;
  readonly events: readonly unknown[];
}

async function recordOne(deps: Parameters<typeof recordLiveEventDetailed>[0], viewer: Viewer | null, input: PushInput, event: unknown) {
  try {
    return await recordLiveEventDetailed(deps, viewer, { teamId: input.teamId, matchId: input.matchId, event });
  } catch {
    return { ok: false as const, error: { kind: "thrown" as const } };
  }
}

/**
 * Uploads a batch of pending events of one match in input order (ES-1, ES-3). Every event goes through the existing
 * `recordLiveEvent` use case (auth, validation, claim check through the caller's fenced store, idempotency), so the
 * rules live in one place. The first rejected or transient event stops the batch: the events after it are `skipped`,
 * never stored, so the server order stays the local order. A failure about the whole request (no session, not a
 * member, claim lost) fails that event and every later one with the same reason.
 */
export async function pushEvents(
  deps: Parameters<typeof recordLiveEventDetailed>[0],
  viewer: Viewer | null,
  input: PushInput,
): Promise<PushBatchResult> {
  const { events } = input;
  if (events.length > MAX_PUSH_BATCH) {
    return { results: events.map((event) => failed(idOf(event), { class: "permanent", reason: "invalid" })), log: null };
  }

  const results: PushOutcome[] = [];
  let log: readonly RecordedEvent[] | null = null;
  let halted: Classification | null = null;
  let stopped = false;

  for (const event of events) {
    const eventId = idOf(event);
    if (halted !== null) {
      results.push(failed(eventId, halted));
      continue;
    }
    if (stopped) {
      results.push({ eventId, status: "skipped" });
      continue;
    }

    const result: LiveResult<RecordedLog> | { ok: false; error: { kind: "thrown" } } = await recordOne(deps, viewer, input, event);
    if (result.ok) {
      const record = result.value.log.find((candidate) => candidate.id === eventId);
      if (record !== undefined) {
        log = result.value.log;
        results.push({ eventId, status: result.value.replayed ? "already-present" : "stored", sequence: record.sequence });
        continue;
      }
      // Accepted but not readable back: without its server sequence the device cannot mark it synced, so it retries.
      results.push(failed(eventId, { class: "transient", reason: "unavailable" }));
      stopped = true;
      continue;
    }

    const classification = classifyOutcome(result.error);
    results.push(failed(eventId, classification));
    if (failsTheRest(classification)) halted = classification;
    else stopped = true;
  }
  return { results, log };
}
