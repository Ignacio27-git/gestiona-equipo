import { createHash } from "node:crypto";

import { describe, expect, it } from "vitest";

import { refreshFingerprint } from "./refresh-fingerprint";
import type { RefreshPlan } from "./refresh-plan";

const sha256 = (text: string): string => createHash("sha256").update(text).digest("hex");

const BASE: RefreshPlan = {
  additions: {
    players: [
      { name: "Ana", sourceRef: "p:ana" },
      { name: "Berta", sourceRef: "p:berta" },
    ],
    matches: [{ opponent: "Rival CF", isHome: true, date: "2027-01-10", round: 1, sourceRef: "m:1:h:rival cf" }],
  },
  links: {
    players: [{ id: "p1", name: "Clara", sourceRef: "p:clara" }],
    matches: [{ id: "m1", opponent: "Otro", isHome: false, date: "2027-01-17", round: 2, sourceRef: "m:2:a:otro", hasEvents: true }],
  },
  warnings: [{ kind: "player-missing", player: { name: "Gone" } }],
  fixturesWithoutDate: 1,
};

describe("refreshFingerprint", () => {
  it("is a 64-character hex digest that carries no name (RR-3)", () => {
    const fingerprint = refreshFingerprint(BASE, sha256);

    expect(fingerprint).toMatch(/^[0-9a-f]{64}$/);
    for (const name of ["Ana", "Berta", "Clara", "Rival", "Otro", "Gone"]) expect(fingerprint).not.toContain(name);
  });

  it("is the same for the same writes and does not depend on item order (RR-8 S5)", () => {
    const shuffled: RefreshPlan = {
      ...BASE,
      additions: { players: [...BASE.additions.players].reverse(), matches: BASE.additions.matches },
    };

    expect(refreshFingerprint(shuffled, sha256)).toBe(refreshFingerprint(BASE, sha256));
  });

  it("ignores warnings and fixtures without a date (RR-8 S3)", () => {
    const warned: RefreshPlan = {
      ...BASE,
      warnings: [{ kind: "ambiguous", item: { entity: "player", name: "Zed" } }],
      fixturesWithoutDate: 9,
    };

    expect(refreshFingerprint(warned, sha256)).toBe(refreshFingerprint(BASE, sha256));
  });

  it("changes when an addition changes (RR-8 S2)", () => {
    const changed: RefreshPlan = {
      ...BASE,
      additions: { ...BASE.additions, players: [...BASE.additions.players, { name: "Dora", sourceRef: "p:dora" }] },
    };

    expect(refreshFingerprint(changed, sha256)).not.toBe(refreshFingerprint(BASE, sha256));
  });

  it("changes when a link changes, including which row it targets (RR-8 S6)", () => {
    const otherTarget: RefreshPlan = {
      ...BASE,
      links: { ...BASE.links, players: [{ id: "p2", name: "Clara", sourceRef: "p:clara" }] },
    };
    const noLinks: RefreshPlan = { ...BASE, links: { players: [], matches: [] } };

    expect(refreshFingerprint(otherTarget, sha256)).not.toBe(refreshFingerprint(BASE, sha256));
    expect(refreshFingerprint(noLinks, sha256)).not.toBe(refreshFingerprint(BASE, sha256));
  });

  it("uses the injected digest", () => {
    const seen: string[] = [];
    const result = refreshFingerprint(BASE, (text) => {
      seen.push(text);
      return "fixed";
    });

    expect(result).toBe("fixed");
    expect(seen).toHaveLength(1);
  });
});
