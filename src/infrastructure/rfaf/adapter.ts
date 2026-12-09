import type {
  ImportedFixture,
  ImportedSquad,
  TeamImporter,
  TeamImportSource,
} from "@/application/importer/team-importer";

import { createRfafClient, type RfafClientDeps } from "./client";
import { toFixtures } from "./map";
import { parseCalendar } from "./parse-calendar";
import { parseSquad } from "./parse-squad";
import { validateSource } from "./source";

export type RfafTeamImporterDeps = RfafClientDeps;

export interface RfafTeamImporter extends TeamImporter {
  /** Requests issued by the latest import, redirect hops and an aborting request included. */
  requestCount(): number;
}

/**
 * RFAF adapter of the TeamImporter port (D-04, D-06, D-28). One import = the team page, then the
 * calendar page, through the guarded client (one host, 3 s apart, at most 15 requests, no retry).
 */
export function createRfafTeamImporter(deps: RfafTeamImporterDeps): RfafTeamImporter {
  let latest: ReturnType<typeof createRfafClient> | null = null;
  return {
    async importTeam(source: TeamImportSource): Promise<{ squad: ImportedSquad; fixtures: ImportedFixture[] }> {
      const valid = validateSource(source);
      // A new client per import: empty cookie jar and a fresh request budget (RP-7, RP-4).
      const client = createRfafClient(deps);
      latest = client;
      const team = parseSquad((await client.get(valid.teamUrl)).body);
      const calendar = parseCalendar((await client.get(valid.calendarUrl)).body);
      return {
        squad: { teamRef: valid.teamRef, teamName: team.teamName, players: team.players },
        fixtures: toFixtures(calendar, team.teamName),
      };
    },
    requestCount: () => latest?.requestCount() ?? 0,
  };
}
