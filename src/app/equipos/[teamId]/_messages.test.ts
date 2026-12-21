import { describe, expect, it } from "vitest";

import { errorForCode, failureCode, failureMessage, noticeForCode, pushReasonCode } from "@/app/equipos/[teamId]/_messages";
import type { LiveFailure } from "@/application/match/live-ports";
import type { TeamFailure } from "@/application/team/ports";

const invalid = (...issues: Extract<TeamFailure, { kind: "invalid" }>["issues"][number][]): TeamFailure => ({ kind: "invalid", issues });

describe("team management messages", () => {
  it("turns every non-validation failure into a closed code and its text", () => {
    expect(failureCode({ kind: "unauthenticated" })).toBe("sin-sesion");
    expect(failureCode({ kind: "forbidden" })).toBe("sin-permiso");
    expect(failureCode({ kind: "not-found" })).toBe("no-encontrado");
    expect(failureCode({ kind: "unavailable" })).toBe("no-disponible");
    expect(errorForCode("sin-permiso")).toBe("No tienes permiso para hacer esto.");
    expect(errorForCode("no-encontrado")).toBe("No se ha encontrado lo que buscas.");
    expect(failureMessage({ kind: "forbidden" })).toBe("No tienes permiso para hacer esto.");
  });

  it("maps the first validation issue to a code that names the field", () => {
    expect(failureCode(invalid({ field: "name", code: "required" }))).toBe("nombre-obligatorio");
    expect(failureCode(invalid({ field: "kits.name", code: "required" }))).toBe("equipacion-obligatoria");
    expect(failureCode(invalid({ field: "kits.name", code: "duplicate", kitId: "k" }))).toBe("equipacion-repetida");
    expect(failureCode(invalid({ field: "kits", code: "out-of-range", min: 1 }))).toBe("ultima-equipacion");
    expect(failureCode(invalid({ field: "kitId", code: "unknown-kit" }))).toBe("sin-equipacion");
    expect(failureCode(invalid({ field: "periods", code: "out-of-range", min: 1, max: 4 }))).toBe("periodos-invalido");
    expect(failureCode(invalid({ field: "substitutions.maxSubstitutions", code: "unknown-kind" }))).toBe("limite-invalido");
    expect(failureCode(invalid({ field: "matchId", code: "required" }))).toBe("datos-invalidos");
  });

  it("names the player, not the team, when the failed field is a player's (3.3)", () => {
    expect(failureCode(invalid({ field: "name", code: "required" }), "player")).toBe("jugador-nombre-obligatorio");
    expect(failureCode(invalid({ field: "name", code: "out-of-range", min: 1, max: 60 }), "player")).toBe("jugador-nombre-largo");
    expect(failureCode(invalid({ field: "name", code: "required" }))).toBe("nombre-obligatorio");
    expect(failureCode(invalid({ field: "position", code: "out-of-range" }), "player")).toBe("posicion-invalida");
    expect(failureCode(invalid({ field: "shirtNumber", code: "not-integer", kitId: "k" }), "player")).toBe("dorsal-invalido");
    expect(failureCode(invalid({ field: "shirtNumber", code: "out-of-range", kitId: "k", min: 1, max: 99 }), "player")).toBe("dorsal-invalido");
    expect(errorForCode("jugador-nombre-obligatorio")).toBe("Escribe el nombre del jugador.");
    expect(errorForCode("jugador-nombre-largo")).toBe("El nombre del jugador admite como máximo 60 caracteres.");
    expect(errorForCode("posicion-invalida")).toBe("Elige una posición de la lista o déjala sin posición.");
    expect(errorForCode("dorsal-invalido")).toBe("Dorsal: un número entero entre 1 y 99.");
  });

  it("writes the bounds into the text of a field that has them", () => {
    expect(errorForCode("periodos-invalido")).toBe("Periodos: un número entero entre 1 y 4.");
    expect(errorForCode("minutos-invalido")).toBe("Minutos por periodo: un número entero entre 1 y 60.");
    expect(errorForCode("ultima-equipacion")).toBe("El equipo necesita al menos una equipación activa.");
    expect(errorForCode("equipacion-repetida")).toBe("Ya hay una equipación activa con ese nombre.");
  });

  it("tells that only 7, 8 or 11 players on the field are allowed", () => {
    const message = "Jugadores en el campo: elige 7, 8 u 11.";
    expect(errorForCode("jugadores-invalido")).toBe(message);
    expect(message).toContain("7, 8 u 11");
    expect(message).not.toMatch(/1-11|Entre 1 y 11|entre 1 y 11/);
    expect(failureCode(invalid({ field: "playersOnField", code: "not-allowed", allowed: [7, 8, 11] }))).toBe("jugadores-invalido");
    expect(failureCode(invalid({ field: "playersOnField", code: "not-integer" }))).toBe("jugadores-invalido");
  });

  it("names the match field a validation issue is about (6.2)", () => {
    expect(failureCode(invalid({ field: "opponent", code: "required" }))).toBe("rival-obligatorio");
    expect(failureCode(invalid({ field: "opponent", code: "out-of-range", min: 1, max: 60 }))).toBe("rival-largo");
    expect(failureCode(invalid({ field: "date", code: "required" }))).toBe("fecha-invalida");
    expect(failureCode(invalid({ field: "date", code: "invalid-date" }))).toBe("fecha-invalida");
    expect(failureCode(invalid({ field: "time", code: "invalid-time" }))).toBe("hora-invalida");
    expect(failureCode(invalid({ field: "time", code: "nonexistent-time" }))).toBe("hora-inexistente");
    expect(failureCode(invalid({ field: "round", code: "not-integer" }))).toBe("jornada-invalida");
    expect(failureCode(invalid({ field: "round", code: "out-of-range", min: 1, max: 99 }))).toBe("jornada-invalida");
    expect(failureCode(invalid({ field: "competition", code: "out-of-range", min: 1, max: 60 }))).toBe("competicion-larga");
    expect(failureCode(invalid({ field: "isHome", code: "not-boolean" }))).toBe("datos-invalidos");
    expect(failureCode(invalid({ field: "kitId", code: "unknown-kit" }))).toBe("sin-equipacion");
    expect(failureCode(invalid({ field: "periodMinutes", code: "out-of-range", min: 1, max: 60 }))).toBe("minutos-invalido");
  });

  it("writes the text of the match codes, with the limits where they have them", () => {
    expect(errorForCode("rival-obligatorio")).toBe("Escribe el nombre del rival.");
    expect(errorForCode("rival-largo")).toBe("El nombre del rival admite como máximo 60 caracteres.");
    expect(errorForCode("fecha-invalida")).toBe("Elige una fecha válida.");
    expect(errorForCode("hora-invalida")).toBe("Escribe la hora con el formato HH:mm, o déjala vacía si está por confirmar.");
    expect(errorForCode("hora-inexistente")).toBe(
      "Esa hora no existe ese día por el cambio de hora. Elige otra o déjala por confirmar.",
    );
    expect(errorForCode("jornada-invalida")).toBe("Jornada: un número entero entre 1 y 99, o déjala vacía.");
    expect(errorForCode("competicion-larga")).toBe("La competición admite como máximo 60 caracteres.");
    expect(errorForCode("rival-desconocido")).toBeNull();
  });

  it("never turns an unknown or malformed code into text", () => {
    expect(errorForCode("<script>alert(1)</script>")).toBeNull();
    expect(errorForCode("toString")).toBeNull();
    expect(errorForCode(["sin-permiso"])).toBeNull();
    expect(errorForCode(undefined)).toBeNull();
  });

  it("knows the notices an action can answer with", () => {
    expect(noticeForCode("guardado")).toBe("Cambios guardados.");
    expect(noticeForCode("creado")).toBe("Añadido correctamente.");
    expect(noticeForCode("archivado")).toBe("Archivado. Puedes recuperarlo desde Archivados.");
    expect(noticeForCode("recuperado")).toBe("Recuperado correctamente.");
    expect(noticeForCode("dorsal-repetido")).toBe(
      "Guardado. Otro jugador ya lleva ese dorsal en esa equipación; puedes dejarlo así o cambiarlo.",
    );
    expect(noticeForCode("nada")).toBeNull();
    expect(noticeForCode(undefined)).toBeNull();
  });
});

describe("live match messages (5.5)", () => {
  it("turns every live-only failure into a closed code and Spanish text", () => {
    const cases: [LiveFailure, string, string][] = [
      [{ kind: "match-started" }, "partido-iniciado", "El partido ya ha empezado: la convocatoria y los invitados no se pueden cambiar."],
      [{ kind: "event-not-allowed" }, "evento-no-permitido", "Esa acción no se puede registrar en el partido en directo."],
      [{ kind: "undo-not-allowed" }, "deshacer-no-permitido", "Ya no se puede deshacer el final de ese periodo."],
      [{ kind: "claim-lost" }, "partido-reservado", "Otro dispositivo está registrando este partido."],
      [{ kind: "match-not-over" }, "partido-no-terminado", "El partido todavía no ha terminado."],
    ];
    for (const [failure, code, text] of cases) {
      expect(failureCode(failure)).toBe(code);
      expect(errorForCode(code)).toBe(text);
      expect(failureMessage(failure)).toBe(text);
    }
  });

  it("gives every permanent push reason a closed code and Spanish text (ES-14)", () => {
    const cases = [
      ["invalid", "evento-rechazado"],
      ["duplicate", "evento-rechazado"],
      ["event-not-allowed", "evento-no-permitido"],
      ["undo-not-allowed", "deshacer-no-permitido"],
      ["match-started", "partido-iniciado"],
      ["not-found", "no-encontrado"],
      ["forbidden", "sin-permiso"],
      ["claim-lost", "partido-reservado"],
    ] as const;
    for (const [reason, code] of cases) {
      expect(pushReasonCode(reason)).toBe(code);
      expect(errorForCode(code)).toEqual(expect.any(String));
    }
  });

  it("words an invalid upload for the sync chip, not for a live save (the stall offers retry or discard)", () => {
    expect(errorForCode(pushReasonCode("invalid"))).toBe("El servidor no acepta este evento. Reinténtalo o descártalo.");
    expect(errorForCode("evento-invalido")).toBe("El evento no es válido. Recarga la pantalla e inténtalo de nuevo.");
  });

  it("keeps the team failures working for live callers", () => {
    const failure: LiveFailure = { kind: "not-found" };
    expect(failureCode(failure)).toBe("no-encontrado");
  });

  it("names an unknown player, and any other malformed event issue as an invalid event", () => {
    expect(failureCode(invalid({ field: "playerId", code: "unknown-player" }))).toBe("jugador-desconocido");
    expect(failureCode(invalid({ field: "scorer", code: "unknown-player" }))).toBe("jugador-desconocido");
    expect(errorForCode("jugador-desconocido")).toBe("Ese jugador no está en la plantilla ni entre los invitados de este partido.");
    for (const field of ["event", "eventId", "at", "type", "starters", "bench", "targetId", "playerId"] as const) {
      expect(failureCode(invalid({ field, code: "required" }))).toBe("evento-invalido");
    }
    expect(errorForCode("evento-invalido")).toBe("El evento no es válido. Recarga la pantalla e inténtalo de nuevo.");
  });
});

