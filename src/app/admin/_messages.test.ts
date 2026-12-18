import { describe, expect, it } from "vitest";

import {
  errorForCode,
  failureCode,
  failureMessage,
  importFailureMessage,
  issueMessage,
  noticeForCode,
  previewFailureMessage,
  refreshFailureMessage,
  REFRESH_STALE_MESSAGE,
  SUMMARY_LABELS,
  warningLabel,
} from "@/app/admin/_messages";

describe("issueMessage", () => {
  it.each([
    [{ field: "email", code: "invalid" }, "El correo no es válido."],
    [{ field: "email", code: "duplicate" }, "Ya existe una cuenta con ese correo."],
    [{ field: "displayName", code: "required" }, "Escribe el nombre del entrenador."],
    [{ field: "displayName", code: "too-long", max: 60 }, "El nombre admite como máximo 60 caracteres."],
    [{ field: "password", code: "required" }, "Escribe una contraseña."],
    [{ field: "password", code: "too-short", min: 10 }, "La contraseña debe tener al menos 10 caracteres."],
    [{ field: "name", code: "required" }, "Escribe el nombre del equipo."],
    [{ field: "name", code: "too-long", max: 60 }, "El nombre admite como máximo 60 caracteres."],
    [{ field: "format", code: "invalid" }, "Elige un formato de partido."],
    [{ field: "userId", code: "invalid" }, "El entrenador no es válido."],
    [{ field: "teamId", code: "invalid" }, "El equipo no es válido."],
    [{ field: "calendarUrl", code: "invalid" }, "El enlace del calendario no es válido. Pega la dirección de la página del calendario en rfaf.es."],
    [{ field: "teamUrl", code: "invalid" }, "El enlace del equipo no es válido. Pega la dirección de la página del equipo en rfaf.es."],
  ] as const)("%j reads %s", (issue, message) => {
    expect(issueMessage(issue)).toBe(message);
  });
});

describe("failureMessage", () => {
  it("joins the issues of an invalid request", () => {
    expect(
      failureMessage({
        kind: "invalid",
        issues: [
          { field: "email", code: "invalid" },
          { field: "password", code: "too-short", min: 10 },
        ],
      }),
    ).toBe("El correo no es válido. La contraseña debe tener al menos 10 caracteres.");
  });

  it.each([
    [{ kind: "unauthenticated" }, "Tu sesión ha caducado. Vuelve a entrar."],
    [{ kind: "forbidden" }, "No tienes permiso para hacer esto."],
    [{ kind: "not-found" }, "No se ha encontrado lo que buscas."],
    [{ kind: "protected", reason: "self" }, "No puedes desactivar tu propia cuenta."],
    [{ kind: "protected", reason: "admin" }, "Las cuentas de administrador no se pueden cambiar desde aquí."],
    [{ kind: "unavailable" }, "No se ha podido completar la operación. Inténtalo de nuevo."],
  ] as const)("%j reads %s", (failure, message) => {
    expect(failureMessage(failure)).toBe(message);
  });
});

describe("query codes", () => {
  it("round-trips every non-validation failure through a short code and back to its message", () => {
    for (const failure of [
      { kind: "unauthenticated" },
      { kind: "forbidden" },
      { kind: "not-found" },
      { kind: "protected", reason: "self" },
      { kind: "protected", reason: "admin" },
      { kind: "unavailable" },
    ] as const) {
      expect(errorForCode(failureCode(failure))).toBe(failureMessage(failure));
    }
  });

  it("collapses a validation failure into the generic unavailable code (the form already showed the details)", () => {
    expect(errorForCode(failureCode({ kind: "invalid", issues: [{ field: "userId", code: "invalid" }] }))).toBe(
      failureMessage({ kind: "unavailable" }),
    );
  });

  it("ignores codes it did not produce, so a crafted URL cannot print arbitrary text", () => {
    expect(errorForCode("<b>hola</b>")).toBeNull();
    expect(errorForCode(undefined)).toBeNull();
    expect(errorForCode(["propia", "admin"])).toBeNull();
    expect(noticeForCode("<script>")).toBeNull();
    expect(noticeForCode(undefined)).toBeNull();
  });

  it("knows the success notices", () => {
    expect(noticeForCode("creado")).toBe("Creado correctamente.");
    expect(noticeForCode("desactivado")).toBe("Cuenta desactivada. Ya no puede entrar.");
    expect(noticeForCode("reactivado")).toBe("Cuenta reactivada.");
  });
});

describe("importFailureMessage", () => {
  it.each([
    ["blocked", "La RFAF ha rechazado la consulta. Espera un rato antes de volver a probar."],
    ["limit-exceeded", "La consulta a la RFAF necesitaba demasiadas peticiones y se ha detenido."],
    ["misconfigured", "RFAF no disponible: la conexión con la RFAF no está configurada."],
    ["unavailable", "RFAF no disponible en este momento. Inténtalo de nuevo más tarde."],
    ["unexpected-page", "La RFAF ha devuelto una página que no reconocemos. Revisa los enlaces."],
  ] as const)("%s reads %s", (reason, message) => {
    expect(importFailureMessage(reason)).toBe(message);
  });

  it("falls back to the unavailable message for a reason it does not know (S-RTO-16)", () => {
    expect(importFailureMessage("something-new")).toBe(importFailureMessage("unavailable"));
    expect(importFailureMessage("")).toBe("RFAF no disponible en este momento. Inténtalo de nuevo más tarde.");
  });

  it("never carries raw error text", () => {
    for (const reason of ["blocked", "limit-exceeded", "misconfigured", "unavailable", "unexpected-page", "x"]) {
      expect(importFailureMessage(reason)).not.toMatch(/HTTP|Error|RFAF_CONTACT|stack|undefined/);
    }
  });
});

describe("previewFailureMessage", () => {
  it("reads an import failure with the message of its reason", () => {
    expect(previewFailureMessage({ kind: "import", reason: "blocked" })).toBe(importFailureMessage("blocked"));
  });

  it("reads every other failure like the rest of the admin area", () => {
    expect(previewFailureMessage({ kind: "forbidden" })).toBe("No tienes permiso para hacer esto.");
    expect(previewFailureMessage({ kind: "invalid", issues: [{ field: "teamUrl", code: "invalid" }] })).toBe(
      "El enlace del equipo no es válido. Pega la dirección de la página del equipo en rfaf.es.",
    );
    expect(previewFailureMessage({ kind: "unavailable" })).toBe(failureMessage({ kind: "unavailable" }));
  });
});

describe("refreshFailureMessage", () => {
  it("tells the admin a team without stored links has nothing to refresh from", () => {
    expect(refreshFailureMessage({ kind: "no-source" })).toBe(
      "Este equipo no tiene enlaces de la RFAF guardados, así que no se puede actualizar.",
    );
  });

  it("maps every importer reason to the existing Spanish message, an unknown reason to unavailable", () => {
    for (const reason of ["blocked", "limit-exceeded", "misconfigured", "unavailable", "unexpected-page"] as const) {
      expect(refreshFailureMessage({ kind: "import", reason })).toBe(importFailureMessage(reason));
    }
    expect(refreshFailureMessage({ kind: "import", reason: "weird" as never })).toBe(importFailureMessage("unavailable"));
  });

  it("reads the admin failures like the rest of the admin area", () => {
    expect(refreshFailureMessage({ kind: "forbidden" })).toBe("No tienes permiso para hacer esto.");
    expect(refreshFailureMessage({ kind: "not-found" })).toBe(failureMessage({ kind: "not-found" }));
  });

  it("has a stale message that asks for a new review before confirming", () => {
    expect(REFRESH_STALE_MESSAGE).toBe(
      "Los datos han cambiado desde la vista previa. Revisa los cambios actualizados antes de confirmar.",
    );
  });
});

describe("summary and warning labels", () => {
  it("labels the linked counts of the import and refresh summaries (P7)", () => {
    expect(SUMMARY_LABELS).toEqual({ playersLinked: "Jugadores vinculados", matchesLinked: "Partidos vinculados" });
  });

  it.each([
    ["player-missing", "Ya no aparece en la RFAF. Se conserva en tu plantilla."],
    ["match-missing", "Ya no aparece en el calendario de la RFAF. Se conserva en tu calendario."],
    ["match-date-changed", "La RFAF indica otra fecha. Se mantiene la tuya."],
    ["ambiguous", "Hay varias coincidencias sin vincular. No se vincula ninguna."],
    ["ref-conflict", "Ya está vinculado a otro elemento de la RFAF. No se cambia."],
  ] as const)("describes the %s warning", (kind, label) => {
    expect(warningLabel(kind)).toBe(label);
  });
});
