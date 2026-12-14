import { describe, expect, test } from "vitest";

import { previewEvent, previewSubstitution } from "@/app/equipos/[teamId]/partidos/[matchId]/directo/_lib/substitution-preview";
import type { RecordedEvent } from "@/domain/match";
import type { MatchFormat } from "@/domain/team";

const MIN = 60_000;
const format = (substitutions: MatchFormat["substitutions"]): MatchFormat => ({ playersOnField: 1, periods: 2, periodMinutes: 25, substitutions });
const roster = ["a", "b", "c"].map((id) => ({ id, name: id.toUpperCase(), number: null, goalkeeper: false, guest: false }));
const log: RecordedEvent[] = [
  { id: "l", at: 0, type: "lineup-set", starters: ["a"], bench: ["b", "c"], sequence: 1 },
  { id: "s", at: 0, type: "period-started", sequence: 2 },
];
const base = { log, roster, now: 10 * MIN, outPlayerId: "a", inPlayerId: "b" };

describe("previewSubstitution", () => {
  test("a plain substitution would raise no warning", () => {
    expect(previewSubstitution({ ...base, format: format({ reentry: true, maxSubstitutions: { kind: "unlimited" } }) })).toEqual([]);
  });

  test("a reentry the format does not allow would warn (S4.11), without blocking: it is only a preview", () => {
    const withSub: RecordedEvent[] = [...log, { id: "x", at: 5 * MIN, type: "substitution", outPlayerId: "a", inPlayerId: "b", sequence: 3 }];
    const warnings = previewSubstitution({
      ...base,
      log: withSub,
      outPlayerId: "b",
      inPlayerId: "a",
      format: format({ reentry: false, maxSubstitutions: { kind: "unlimited" } }),
    });
    expect(warnings.map((warning) => warning.code)).toEqual(["reentry"]);
  });

  test("going over the limit of changes would warn", () => {
    const warnings = previewSubstitution({ ...base, format: format({ reentry: true, maxSubstitutions: { kind: "limited", max: 0 } }) });
    expect(warnings).toEqual([expect.objectContaining({ code: "max-substitutions", max: 0, count: 1 })]);
  });

  test("a player who is not on the field would warn", () => {
    const warnings = previewSubstitution({ ...base, outPlayerId: "c", format: format({ reentry: true, maxSubstitutions: { kind: "unlimited" } }) });
    expect(warnings.map((warning) => warning.code)).toContain("out-not-on-field");
  });

  test("only the warnings of the previewed event are returned, not the ones already in the log", () => {
    const overLimit: RecordedEvent[] = [...log, { id: "x", at: 5 * MIN, type: "substitution", outPlayerId: "a", inPlayerId: "b", sequence: 3 }];
    const warnings = previewSubstitution({
      ...base,
      log: overLimit,
      outPlayerId: "b",
      inPlayerId: "c",
      format: format({ reentry: true, maxSubstitutions: { kind: "limited", max: 1 } }),
    });
    expect(warnings.map((warning) => warning.code)).toEqual(["max-substitutions"]);
    expect(warnings[0]).toMatchObject({ count: 2, max: 1 });
  });
});

describe("previewEvent", () => {
  const f = format({ reentry: true, maxSubstitutions: { kind: "unlimited" } });
  const input = { log, roster, now: 10 * MIN, format: f };

  test("a late substitution inside the played time previews no warning (MC7.1)", () => {
    expect(previewEvent({ ...input, draft: { type: "late-substitution", outPlayerId: "a", inPlayerId: "b", minute: { period: 1, minute: 5 } } })).toEqual([]);
  });

  test("a late substitution past what was played previews the clamp warning", () => {
    const warnings = previewEvent({ ...input, draft: { type: "late-substitution", outPlayerId: "a", inPlayerId: "b", minute: { period: 1, minute: 40 } } });
    expect(warnings.map((warning) => warning.code)).toEqual(["late-substitution-clamped"]);
  });

  test("a late substitution in a period that was never played previews the period warning", () => {
    const warnings = previewEvent({ ...input, draft: { type: "late-substitution", outPlayerId: "a", inPlayerId: "b", minute: { period: 2, minute: 3 } } });
    expect(warnings.map((warning) => warning.code)).toEqual(["late-substitution-period"]);
  });

  test("a late goal by a player who was on the bench at that minute previews scorer-not-on-field, never clock-not-running", () => {
    const warnings = previewEvent({ ...input, draft: { type: "goal-scored", scorer: "b", minute: { period: 1, minute: 5 } } });
    expect(warnings.map((warning) => warning.code)).toEqual(["scorer-not-on-field"]);
  });

  test("a late goal by a player on the field previews nothing", () => {
    expect(previewEvent({ ...input, draft: { type: "goal-scored", scorer: "a", minute: { period: 1, minute: 5 } } })).toEqual([]);
  });

  test("a goal entered before the kickoff previews goal-before-start", () => {
    const warnings = previewEvent({ ...input, log: [log[0]!], draft: { type: "opponent-goal-scored" } });
    expect(warnings.map((warning) => warning.code)).toEqual(["goal-before-start"]);
  });
});
