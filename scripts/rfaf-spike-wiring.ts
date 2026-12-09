// Real wiring of the spike's importer and fixture reader (step 0.6). Kept apart from the thin
// entry so the default offline mode can be tested.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { createRfafTeamImporter } from "@/infrastructure/rfaf";

import type { SpikeIo } from "./rfaf-spike-core";

export const FIXTURES_DIR = "src/infrastructure/rfaf/__fixtures__";

/** Reads one anonymized fixture, or undefined when it does not exist. */
export function readFixture(name: string): Uint8Array | undefined {
  const path = join(FIXTURES_DIR, name);
  return existsSync(path) ? new Uint8Array(readFileSync(path)) : undefined;
}

/** Runs one import and reports counts only: names of players are never printed. */
export const execute: SpikeIo["execute"] = async (options, deps) => {
  const importer = createRfafTeamImporter(deps);
  const { squad, fixtures } = await importer.importTeam(options.source);
  return {
    lines: [
      `team ${squad.teamName}`,
      `players ${squad.players.length} (${squad.players.filter((player) => player.shirtNumber !== null).length} with a shirt number)`,
      `fixtures ${fixtures.length} (${fixtures.filter((fixture) => fixture.date !== null).length} with a date, ${fixtures.filter((fixture) => fixture.time !== null).length} with a time)`,
    ],
    requestCount: importer.requestCount(),
  };
};
