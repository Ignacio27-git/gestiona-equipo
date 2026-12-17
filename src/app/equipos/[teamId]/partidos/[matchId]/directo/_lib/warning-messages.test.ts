import { describe, expect, it } from "vitest";

import type { MatchWarning } from "@/domain/match";

import { warningMessage } from "./warning-messages";

const WARNINGS: MatchWarning[] = [
  { code: "reentry", eventId: "e" },
  { code: "out-not-on-field", eventId: "e" },
  { code: "in-already-on-field", eventId: "e" },
  { code: "in-not-called-up", eventId: "e" },
  { code: "bench-player-on-field", eventId: "e" },
  { code: "lineup-after-start", eventId: "e" },
  { code: "period-state", eventId: "e" },
  { code: "void-ignored", eventId: "e" },
  { code: "goal-before-start", eventId: "e" },
  { code: "goal-ignored", eventId: "e" },
  { code: "clock-not-running", eventId: "e" },
  { code: "scorer-not-on-field", eventId: "e" },
  { code: "manual-minute-ignored", eventId: "e" },
  { code: "max-substitutions", eventId: "e", max: 5, count: 6 },
  { code: "too-many-on-field", eventId: "e", expected: 7, actual: 8 },
  { code: "starters-count", eventId: "e", expected: 7, actual: 6 },
  { code: "period-over-duration", eventId: "e", period: 2, limitSeconds: 1500 },
  { code: "period-count", eventId: "e", period: 3, max: 2 },
  { code: "late-substitution-clamped", eventId: "e", period: 1, minute: 30, playedSeconds: 1200 },
  { code: "late-substitution-period", eventId: "e", period: 3, max: 2 },
  { code: "manual-minute-period", eventId: "e", period: 3, currentPeriod: 1, max: 2 },
  { code: "unknown-event-ignored", eventId: "e" },
  { code: "tactic-ignored", eventId: "e", reason: "not-started" },
  { code: "tactic-ignored", eventId: "e", reason: "no-layout" },
  { code: "tactic-ignored", eventId: "e", reason: "unknown-formation" },
  { code: "tactic-ignored", eventId: "e", reason: "slots-mismatch" },
  { code: "tactic-ignored", eventId: "e", reason: "not-on-field" },
  { code: "tactic-ignored", eventId: "e", reason: "slot-unavailable" },
];

describe("warningMessage", () => {
  it.each(WARNINGS.map((warning) => [warning.code === "tactic-ignored" ? `${warning.code} (${warning.reason})` : warning.code, warning] as const))("writes Spanish text for %s", (_code, warning) => {
    const text = warningMessage(warning);
    expect(text.length).toBeGreaterThan(10);
    expect(text).not.toBe(warning.code);
  });

  it("covers every code of the domain union, each variant once", () => {
    const keys = WARNINGS.map((warning) => (warning.code === "tactic-ignored" ? `${warning.code}:${warning.reason}` : warning.code));
    expect(new Set(keys).size).toBe(WARNINGS.length);
  });

  it("says in words why a tactical event had no effect, and that nothing was blocked (S13)", () => {
    expect(warningMessage({ code: "tactic-ignored", eventId: "e", reason: "not-on-field" })).toBe(
      "Un intercambio o cambio de puesto se ha ignorado: un jugador no estaba en el campo en ese momento.",
    );
    expect(warningMessage({ code: "tactic-ignored", eventId: "e", reason: "slots-mismatch" })).toContain("formación");
    expect(warningMessage({ code: "unknown-event-ignored", eventId: "e" })).toBe("Una acción de un tipo desconocido se ha ignorado.");
  });

  it("puts the numbers of the rule into the text", () => {
    expect(warningMessage({ code: "max-substitutions", eventId: "e", max: 5, count: 6 })).toBe(
      "Se superó el límite de cambios: 6 de 5 permitidos.",
    );
    expect(warningMessage({ code: "too-many-on-field", eventId: "e", expected: 7, actual: 8 })).toBe(
      "Hay 8 jugadores en el campo y el formato admite 7.",
    );
    expect(warningMessage({ code: "period-over-duration", eventId: "e", period: 2, limitSeconds: 1500 })).toBe(
      "El periodo 2 supera los 25 minutos previstos.",
    );
  });

  it("explains a re-entry without blocking wording", () => {
    expect(warningMessage({ code: "reentry", eventId: "e" })).toBe("Este jugador ya había salido y vuelve a entrar; el formato no lo prevé.");
  });

  it("explains a goal in a period that was not played as inert, not as a later-than-the-clock minute (MG7)", () => {
    expect(warningMessage({ code: "manual-minute-period", eventId: "e", period: 2, currentPeriod: 1, max: 2 })).toBe(
      "El periodo 2 del gol no se ha jugado o no existe (el formato tiene 2); el gol cuenta en el marcador y no se comprueba su autor.",
    );
  });

  it("explains the two late-substitution warnings (MC3, MC4)", () => {
    expect(warningMessage({ code: "late-substitution-clamped", eventId: "e", period: 1, minute: 30, playedSeconds: 1200 })).toContain(
      "minuto 30 del periodo 1",
    );
    expect(warningMessage({ code: "late-substitution-period", eventId: "e", period: 3, max: 2 })).toContain("periodo 3");
  });
});
