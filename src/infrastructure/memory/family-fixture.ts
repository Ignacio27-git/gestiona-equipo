/** Shared fixture for the family-link tests: in-memory team, link store and tokens with a movable clock. */
import type { FamilyLinkDeps } from "@/application/family/ports";

import { createInMemoryFamilyLinks } from "./family-links";
import { createFakeFamilyTokens } from "./family-tokens";
import { F7_2X25 } from "./match-fixture";
import { createInMemoryTeam, type InMemoryTeamOptions } from "./in-memory-team";

export async function familySetup(options: InMemoryTeamOptions & { now?: number; failLinksWith?: Error } = {}) {
  const { now, failLinksWith, ...teamOptions } = options;
  const memory = createInMemoryTeam(teamOptions);
  const seeded = await memory.seedTeam("Benjamín", { format: F7_2X25, kitName: "Home" });
  const clock = { current: now ?? 0 };
  const links = createInMemoryFamilyLinks({ now: () => clock.current, failWith: failLinksWith });
  const tokens = createFakeFamilyTokens();
  const deps: FamilyLinkDeps = { team: memory.team, links, tokens };
  return { memory, ...seeded, format: F7_2X25, clock, links, tokens, deps };
}
