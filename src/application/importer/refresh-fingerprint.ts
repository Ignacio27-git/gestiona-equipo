import type { RefreshPlan } from "./refresh-plan";

/**
 * The opaque fingerprint of what a refresh would WRITE (RR-8): additions and links only, so a change that alters
 * just the warnings does not make the confirmation stale. Items are sorted, so the order of the RFAF page does
 * not matter. The digest is injected (SHA-256 hex in production), keeping this module free of runtime APIs; the
 * result is a hash and carries no names (RR-3).
 */
export function refreshFingerprint(plan: RefreshPlan, digest: (text: string) => string): string {
  const sorted = <T>(items: readonly T[]): string[] => items.map((item) => JSON.stringify(item)).sort();
  const writes = {
    addPlayers: sorted(plan.additions.players),
    addMatches: sorted(plan.additions.matches),
    linkPlayers: sorted(plan.links.players.map((link) => ({ id: link.id, sourceRef: link.sourceRef }))),
    linkMatches: sorted(plan.links.matches.map((link) => ({ id: link.id, sourceRef: link.sourceRef }))),
  };
  return digest(JSON.stringify(writes));
}
