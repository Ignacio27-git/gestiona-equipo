import "server-only";

import type { TeamImporter } from "@/application/importer/team-importer";
import { createRfafTeamImporter, type RfafTeamImporterDeps } from "@/infrastructure/rfaf";

/** One request may take at most this long before the import ends as unavailable (RTO-7). */
export const RFAF_REQUEST_TIMEOUT_MS = 10_000;

/** The whole import (both pages, spacing included) may take at most this long; the page allows 60 s. */
export const RFAF_IMPORT_DEADLINE_MS = 45_000;

export interface RfafWiring {
  readonly fetch: RfafTeamImporterDeps["fetch"];
  readonly sleep: RfafTeamImporterDeps["sleep"];
  readonly now: RfafTeamImporterDeps["now"];
  /** Read when an import starts, so a missing value is reported inside the use case. */
  readonly contact: () => string | undefined;
  readonly requestTimeoutMs: number;
  readonly importDeadlineMs: number;
}

const DEFAULTS: RfafWiring = {
  fetch: (url, init) => fetch(url, init),
  sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  now: () => Date.now(),
  contact: () => process.env.RFAF_CONTACT,
  requestTimeoutMs: RFAF_REQUEST_TIMEOUT_MS,
  importDeadlineMs: RFAF_IMPORT_DEADLINE_MS,
};

/**
 * The RFAF importer for the admin onboarding. Nothing is built until an import starts: the contact is read
 * then, and a blank one ends the import as `misconfigured` before any request, inside the use case (D-06).
 * Every request carries a timeout and the whole import a deadline, both owned here and not by the adapter.
 */
export function createRfafImporter(overrides: Partial<RfafWiring> = {}): TeamImporter {
  const wiring: RfafWiring = { ...DEFAULTS, ...overrides };
  return {
    importTeam(source) {
      const deadline = AbortSignal.timeout(wiring.importDeadlineMs);
      return createRfafTeamImporter({
        fetch: (url, init) =>
          wiring.fetch(url, {
            ...init,
            signal: AbortSignal.any([AbortSignal.timeout(wiring.requestTimeoutMs), deadline]),
          }),
        sleep: wiring.sleep,
        now: wiring.now,
        contact: wiring.contact(),
      }).importTeam(source);
    },
  };
}
