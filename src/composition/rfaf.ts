import "server-only";

import { ImporterError, type TeamImporter } from "@/application/importer/team-importer";
import { createRfafTeamImporter, type RfafTeamImporterDeps, type RfafTraceEvent } from "@/infrastructure/rfaf";

/** One request may take at most this long before the import ends as unavailable (RTO-7). */
export const RFAF_REQUEST_TIMEOUT_MS = 10_000;

/** The whole import (both pages, spacing included) may take at most this long; the page allows 60 s. */
export const RFAF_IMPORT_DEADLINE_MS = 45_000;

/** Where the one diagnostic line of an import goes: `error` for a failed import, `info` for a successful one. */
export type RfafLogSink = (level: "info" | "error", line: string) => void;

/** Prefix of every diagnostic line; the rest of the line is one JSON object (step 3.4, D-53). */
const LOG_PREFIX = "rfaf-import ";
const MAX_LOGGED_EVENTS = 50;
const MAX_LINE_BYTES = 16 * 1024;
const NAME_TOKEN = /^[A-Za-z0-9_.-]{1,40}$/;

export interface RfafWiring {
  readonly fetch: RfafTeamImporterDeps["fetch"];
  readonly sleep: RfafTeamImporterDeps["sleep"];
  readonly now: RfafTeamImporterDeps["now"];
  /** Read when an import starts, so a missing value is reported inside the use case. */
  readonly contact: () => string | undefined;
  readonly requestTimeoutMs: number;
  readonly importDeadlineMs: number;
  /** Receives one line per import. Undefined (or a no-op) switches the diagnostics off entirely. */
  readonly log: RfafLogSink | undefined;
}

const DEFAULTS: RfafWiring = {
  fetch: (url, init) => fetch(url, init),
  sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  now: () => Date.now(),
  contact: () => process.env.RFAF_CONTACT,
  requestTimeoutMs: RFAF_REQUEST_TIMEOUT_MS,
  importDeadlineMs: RFAF_IMPORT_DEADLINE_MS,
  log: (level, line) => (level === "error" ? console.error(line) : console.info(line)),
};

/** `reason` of an ImporterError, or `error:<name>` for anything else. The message is never logged. */
function reasonOf(error: unknown): string {
  if (error instanceof ImporterError) return error.reason;
  const name = (error as { name?: unknown } | null)?.name;
  return `error:${typeof name === "string" && NAME_TOKEN.test(name) ? name : "unknown"}`;
}

/** The failure line: at most 50 events and 16 KB, later events dropped and counted in `droppedEvents`. */
function failedLine(reason: string, requests: number, elapsedMs: number, events: readonly RfafTraceEvent[], seen: number): string {
  let kept = events.slice(0, MAX_LOGGED_EVENTS);
  for (;;) {
    const dropped = seen - kept.length;
    const line =
      LOG_PREFIX +
      JSON.stringify({ v: 1, outcome: "failed", reason, requests, elapsedMs, events: kept, ...(dropped > 0 ? { droppedEvents: dropped } : {}) });
    if (kept.length === 0 || Buffer.byteLength(line) <= MAX_LINE_BYTES) return line;
    kept = kept.slice(0, -1);
  }
}

/** Writes the line, swallowing any failure of building or delivering it: diagnostics never change an import (RID-9). */
function write(log: RfafLogSink | undefined, level: "info" | "error", build: () => string): void {
  if (log === undefined) return;
  try {
    log(level, build());
  } catch {
    // Nothing to do: the import result is what matters.
  }
}

/**
 * The RFAF importer for the admin onboarding. Nothing is built until an import starts: the contact is read
 * then, and a blank one ends the import as `misconfigured` before any request, inside the use case (D-06).
 * Every request carries a timeout and the whole import a deadline, both owned here and not by the adapter.
 */
export function createRfafImporter(overrides: Partial<RfafWiring> = {}): TeamImporter {
  const wiring: RfafWiring = { ...DEFAULTS, ...overrides };
  return {
    async importTeam(source) {
      const startedAt = wiring.now();
      const deadline = AbortSignal.timeout(wiring.importDeadlineMs);
      // One private buffer per import, flushed once when it settles and then dropped (RID-10).
      const events: RfafTraceEvent[] = [];
      let seen = 0;
      const importer = createRfafTeamImporter({
        fetch: (url, init) =>
          wiring.fetch(url, {
            ...init,
            signal: AbortSignal.any([AbortSignal.timeout(wiring.requestTimeoutMs), deadline]),
          }),
        sleep: wiring.sleep,
        now: wiring.now,
        contact: wiring.contact(),
        onTrace: (event) => {
          seen += 1;
          if (events.length < MAX_LOGGED_EVENTS) events.push(event);
        },
      });
      try {
        const result = await importer.importTeam(source);
        write(wiring.log, "info", () => `${LOG_PREFIX}${JSON.stringify({ v: 1, outcome: "ok", requests: importer.requestCount() })}`);
        return result;
      } catch (error) {
        write(wiring.log, "error", () =>
          failedLine(reasonOf(error), importer.requestCount(), wiring.now() - startedAt, events, seen),
        );
        throw error;
      }
    },
  };
}
