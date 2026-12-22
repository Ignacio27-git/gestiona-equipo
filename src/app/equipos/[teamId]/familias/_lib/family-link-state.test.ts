import { describe, expect, it } from "vitest";

import { dateLabel, failureText, INITIAL_STATE } from "@/app/equipos/[teamId]/familias/_lib/family-link-state";

describe("dateLabel", () => {
  it("formats an instant as the Madrid calendar day in es-ES", () => {
    expect(dateLabel(Date.parse("2026-12-21T10:00:00Z"))).toBe("21 dic 2026");
  });

  it("uses the Madrid day, not the UTC one, around midnight", () => {
    // 2026-12-21 23:30Z is already 2026-12-22 00:30 in Madrid (CET).
    expect(dateLabel(Date.parse("2026-12-21T23:30:00Z"))).toBe("22 dic 2026");
  });
});

describe("failureText", () => {
  it.each([
    [{ kind: "forbidden" as const }, "No tienes permiso para gestionar el enlace de este equipo."],
    [{ kind: "not-found" as const }, "No se ha encontrado el equipo."],
    [{ kind: "exists" as const }, "El equipo ya tiene un enlace activo. Si lo necesitas de nuevo, regéneralo."],
    [{ kind: "missing" as const }, "El equipo no tiene un enlace activo."],
    [{ kind: "unconfirmed" as const }, "Confirma la acción para continuar."],
    [{ kind: "unauthenticated" as const }, "Tu sesión ha caducado. Vuelve a entrar."],
    [{ kind: "unavailable" as const }, "No se ha podido completar la operación. Inténtalo de nuevo."],
  ])("explains %o in Spanish", (failure, text) => {
    expect(failureText(failure)).toBe(text);
  });

  it("falls back to the generic copy for an invalid request", () => {
    expect(failureText({ kind: "invalid", issues: [] })).toBe("No se ha podido completar la operación. Inténtalo de nuevo.");
  });
});

describe("INITIAL_STATE", () => {
  it("starts idle, with no token", () => {
    expect(INITIAL_STATE).toEqual({ kind: "idle" });
  });
});
