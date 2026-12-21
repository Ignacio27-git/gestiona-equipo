import { describe, expect, it } from "vitest";

import { createInMemoryFamilyCalendar } from "@/infrastructure/memory/family-calendar";
import { createFakeFamilyTokens } from "@/infrastructure/memory/family-tokens";

import { familyCalendar } from "./family-calendar";
import type { FamilyMatch } from "./ports";

const TOKEN = "AbCdEfGhIjKlMnOpQrStUvWxYz0123456789_-abcde";
const NOW = Date.UTC(2026, 11, 21, 10, 0);

function match(id: string, date: string, kickoffAt: number | null, opponent: string): FamilyMatch {
  return { id, date, kickoffAt, opponent, isHome: true, round: null, competition: null };
}

function setup(matches: FamilyMatch[]) {
  const tokens = createFakeFamilyTokens();
  const source = createInMemoryFamilyCalendar();
  source.register(tokens.hash(TOKEN), { teamName: "Benjamín", matches });
  return { tokens, source, deps: { source, tokens } };
}

describe("familyCalendar", () => {
  it("splits Próximos ascending and Jugados descending around the Madrid day of now (S-FC-2)", async () => {
    const s = setup([
      match("0", "2027-01-05", null, "Third"),
      match("1", "2026-12-10", null, "Past"),
      match("2", "2026-12-28", null, "Second"),
      match("3", "2026-12-05", null, "Older"),
    ]);

    const view = await familyCalendar(s.deps, TOKEN, NOW);

    expect(view?.teamName).toBe("Benjamín");
    expect(view?.upcoming.map((m) => m.opponent)).toEqual(["Second", "Third"]);
    expect(view?.played.map((m) => m.opponent)).toEqual(["Past", "Older"]);
  });

  it("keeps a match of today upcoming, and moves it to played the next Madrid day", async () => {
    const s = setup([match("0", "2026-12-21", null, "Today")]);

    expect((await familyCalendar(s.deps, TOKEN, NOW))?.upcoming).toHaveLength(1);
    expect((await familyCalendar(s.deps, TOKEN, Date.UTC(2026, 11, 21, 23, 30)))?.played).toHaveLength(1);
  });

  it("puts a timed match before a to-be-confirmed one on the same day and keeps null kickoffs (S-FC-3)", async () => {
    const s = setup([match("0", "2026-12-28", null, "Tbc"), match("1", "2026-12-28", Date.UTC(2026, 11, 28, 9), "Timed")]);

    const view = await familyCalendar(s.deps, TOKEN, NOW);

    expect(view?.upcoming.map((m) => [m.opponent, m.kickoffAt])).toEqual([
      ["Timed", Date.UTC(2026, 11, 28, 9)],
      ["Tbc", null],
    ]);
  });

  it("looks the link up by the hash, never by the plaintext token (FC-2)", async () => {
    const s = setup([]);

    await familyCalendar(s.deps, TOKEN, NOW);

    expect(s.source.reads()).toEqual([s.tokens.hash(TOKEN)]);
    expect(s.source.reads()).not.toContain(TOKEN);
  });

  it("answers an empty calendar, not null, for a team with a link and no matches (S-FC-13)", async () => {
    const s = setup([]);

    expect(await familyCalendar(s.deps, TOKEN, NOW)).toEqual({ teamName: "Benjamín", upcoming: [], played: [] });
  });

  it("answers null for a well-formed but unknown token (S-FC-8)", async () => {
    const s = setup([]);
    const unknown = "Z".repeat(43);

    expect(await familyCalendar(s.deps, unknown, NOW)).toBeNull();
    expect(s.source.reads()).toEqual([s.tokens.hash(unknown)]);
  });

  it.each(["abc", `${"a".repeat(42)}+`, "a".repeat(44), "", undefined, null, 42])(
    "answers null for the malformed token %j without reaching the source (S-FC-7)",
    async (malformed) => {
      const s = setup([]);

      expect(await familyCalendar(s.deps, malformed, NOW)).toBeNull();
      expect(s.source.reads()).toEqual([]);
    },
  );

  it("lets a source failure propagate instead of disguising an outage as a 404", async () => {
    const s = setup([]);
    s.source.failWith(new Error("down"));

    await expect(familyCalendar(s.deps, TOKEN, NOW)).rejects.toThrow("down");
  });
});
