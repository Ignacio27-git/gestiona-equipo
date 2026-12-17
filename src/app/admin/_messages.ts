import type { AdminFailure, AdminIssue } from "@/application/access/admin-guard";
import type { ImportFailure } from "@/application/importer/team-onboarding";

/** Spanish copy for what an admin action can answer. Nothing here repeats text from the backend. */

const ISSUE_MESSAGES: Record<string, string> = {
  "email.invalid": "El correo no es válido.",
  "email.duplicate": "Ya existe una cuenta con ese correo.",
  "displayName.required": "Escribe el nombre del entrenador.",
  "password.required": "Escribe una contraseña.",
  "name.required": "Escribe el nombre del equipo.",
  "kitName.required": "Escribe el nombre de la primera equipación.",
  "format.invalid": "Elige un formato de partido.",
  "userId.invalid": "El entrenador no es válido.",
  "teamId.invalid": "El equipo no es válido.",
  "calendarUrl.invalid": "El enlace del calendario no es válido. Pega la dirección de la página del calendario en rfaf.es.",
  "teamUrl.invalid": "El enlace del equipo no es válido. Pega la dirección de la página del equipo en rfaf.es.",
};

export function issueMessage(issue: AdminIssue): string {
  if (issue.code === "too-short") return `La contraseña debe tener al menos ${issue.min} caracteres.`;
  if (issue.code === "too-long") return `El nombre admite como máximo ${issue.max} caracteres.`;
  return ISSUE_MESSAGES[`${issue.field}.${issue.code}`] ?? "Revisa los datos.";
}

const FAILURE_MESSAGES = {
  unauthenticated: "Tu sesión ha caducado. Vuelve a entrar.",
  forbidden: "No tienes permiso para hacer esto.",
  "not-found": "No se ha encontrado lo que buscas.",
  unavailable: "No se ha podido completar la operación. Inténtalo de nuevo.",
} as const;

export function failureMessage(failure: AdminFailure): string {
  switch (failure.kind) {
    case "invalid":
      return failure.issues.map(issueMessage).join(" ");
    case "protected":
      return failure.reason === "self"
        ? "No puedes desactivar tu propia cuenta."
        : "Las cuentas de administrador no se pueden cambiar desde aquí.";
    default:
      return FAILURE_MESSAGES[failure.kind];
  }
}

const UNAVAILABLE_IMPORT = "RFAF no disponible en este momento. Inténtalo de nuevo más tarde.";

const IMPORT_MESSAGES: Record<string, string> = {
  blocked: "La RFAF ha rechazado la consulta. Espera un rato antes de volver a probar.",
  "limit-exceeded": "La consulta a la RFAF necesitaba demasiadas peticiones y se ha detenido.",
  misconfigured: "RFAF no disponible: la conexión con la RFAF no está configurada.",
  unavailable: UNAVAILABLE_IMPORT,
  "unexpected-page": "La RFAF ha devuelto una página que no reconocemos. Revisa los enlaces.",
};

/** Spanish text for an import that ended. A reason the app does not know reads as «unavailable»; no upstream text is shown. */
export function importFailureMessage(reason: string): string {
  return Object.hasOwn(IMPORT_MESSAGES, reason) ? IMPORT_MESSAGES[reason]! : UNAVAILABLE_IMPORT;
}

export function previewFailureMessage(failure: AdminFailure | ImportFailure): string {
  return failure.kind === "import" ? importFailureMessage(failure.reason) : failureMessage(failure);
}

// Redirects after an action carry a short code in the URL. Only codes listed here turn back into text, so a
// crafted `?error=` can never print arbitrary content.
const ERROR_CODES = {
  "sin-sesion": FAILURE_MESSAGES.unauthenticated,
  "sin-permiso": FAILURE_MESSAGES.forbidden,
  "no-encontrado": FAILURE_MESSAGES["not-found"],
  propia: failureMessage({ kind: "protected", reason: "self" }),
  admin: failureMessage({ kind: "protected", reason: "admin" }),
  "no-disponible": FAILURE_MESSAGES.unavailable,
} as const satisfies Record<string, string>;

export function failureCode(failure: AdminFailure): keyof typeof ERROR_CODES {
  switch (failure.kind) {
    case "unauthenticated":
      return "sin-sesion";
    case "forbidden":
      return "sin-permiso";
    case "not-found":
      return "no-encontrado";
    case "protected":
      return failure.reason === "self" ? "propia" : "admin";
    default:
      return "no-disponible";
  }
}

export function errorForCode(code: unknown): string | null {
  return typeof code === "string" && Object.hasOwn(ERROR_CODES, code) ? ERROR_CODES[code as keyof typeof ERROR_CODES] : null;
}

const NOTICES = {
  creado: "Creado correctamente.",
  desactivado: "Cuenta desactivada. Ya no puede entrar.",
  reactivado: "Cuenta reactivada.",
} as const satisfies Record<string, string>;

export type NoticeCode = keyof typeof NOTICES;

export function noticeForCode(code: unknown): string | null {
  return typeof code === "string" && Object.hasOwn(NOTICES, code) ? NOTICES[code as NoticeCode] : null;
}
