import type { FieldError } from "@/domain/shared/field-error";
import type { LiveFailure } from "@/application/match/live-ports";
import type { PermanentReason } from "@/application/match/push-events";
import {
  COMPETITION_MAX_LENGTH,
  FORMAT_BOUNDS,
  NAME_MAX_LENGTH,
  ROUND_BOUNDS,
  SHIRT_NUMBER_BOUNDS,
} from "@/application/team/presentation";

/**
 * Spanish copy for what a team-management action can answer. Redirects after an action carry a short code
 * in the URL; only the codes listed here turn back into text, so a crafted `?error=` or `?aviso=` can never
 * print arbitrary content, and nothing here repeats text from the backend.
 */

const { periods, periodMinutes } = FORMAT_BOUNDS;
const between = (label: string, bounds: { min: number; max: number }) =>
  `${label}: un número entero entre ${bounds.min} y ${bounds.max}.`;

const ERRORS = {
  "sin-sesion": "Tu sesión ha caducado. Vuelve a entrar.",
  "sin-permiso": "No tienes permiso para hacer esto.",
  "no-encontrado": "No se ha encontrado lo que buscas.",
  "no-disponible": "No se ha podido completar la operación. Inténtalo de nuevo.",
  "nombre-obligatorio": "Escribe el nombre del equipo.",
  "nombre-largo": `El nombre del equipo admite como máximo ${NAME_MAX_LENGTH} caracteres.`,
  "equipacion-obligatoria": "Escribe el nombre de la equipación.",
  "equipacion-larga": `El nombre de la equipación admite como máximo ${NAME_MAX_LENGTH} caracteres.`,
  "equipacion-repetida": "Ya hay una equipación activa con ese nombre.",
  "ultima-equipacion": "El equipo necesita al menos una equipación activa.",
  "sin-equipacion": "Esa equipación ya no existe.",
  "jugadores-invalido": "Jugadores en el campo: elige 7, 8 u 11.",
  "periodos-invalido": between("Periodos", periods),
  "minutos-invalido": between("Minutos por periodo", periodMinutes),
  "limite-invalido": "Límite de cambios: elige una opción y, si es limitado, un número entero de 1 en adelante.",
  "jugador-nombre-obligatorio": "Escribe el nombre del jugador.",
  "jugador-nombre-largo": `El nombre del jugador admite como máximo ${NAME_MAX_LENGTH} caracteres.`,
  "posicion-invalida": "Elige una posición de la lista o déjala sin posición.",
  "dorsal-invalido": between("Dorsal", SHIRT_NUMBER_BOUNDS),
  "rival-obligatorio": "Escribe el nombre del rival.",
  "rival-largo": `El nombre del rival admite como máximo ${NAME_MAX_LENGTH} caracteres.`,
  "fecha-invalida": "Elige una fecha válida.",
  "hora-invalida": "Escribe la hora con el formato HH:mm, o déjala vacía si está por confirmar.",
  "hora-inexistente": "Esa hora no existe ese día por el cambio de hora. Elige otra o déjala por confirmar.",
  "jornada-invalida": `Jornada: un número entero entre ${ROUND_BOUNDS.min} y ${ROUND_BOUNDS.max}, o déjala vacía.`,
  "competicion-larga": `La competición admite como máximo ${COMPETITION_MAX_LENGTH} caracteres.`,
  "datos-invalidos": "Revisa los datos.",
  "partido-iniciado": "El partido ya ha empezado: la convocatoria y los invitados no se pueden cambiar.",
  "evento-no-permitido": "Esa acción no se puede registrar en el partido en directo.",
  "deshacer-no-permitido": "Ya no se puede deshacer el final de ese periodo.",
  "jugador-desconocido": "Ese jugador no está en la plantilla ni entre los invitados de este partido.",
  "evento-invalido": "El evento no es válido. Recarga la pantalla e inténtalo de nuevo.",
  "evento-rechazado": "El servidor no acepta este evento. Reinténtalo o descártalo.",
  "partido-reservado": "Otro dispositivo está registrando este partido.",
  "partido-no-terminado": "El partido todavía no ha terminado.",
} as const satisfies Record<string, string>;

export type ErrorCode = keyof typeof ERRORS;

/** What a failed action was about: `name` means the team's name or a player's. */
export type Subject = "team" | "player";

function nameCode(code: FieldError["code"], subject: Subject): ErrorCode {
  const [required, tooLong]: [ErrorCode, ErrorCode] =
    subject === "player" ? ["jugador-nombre-obligatorio", "jugador-nombre-largo"] : ["nombre-obligatorio", "nombre-largo"];
  if (code === "required") return required;
  return code === "out-of-range" ? tooLong : "datos-invalidos";
}

/** The first issue decides the code: a redirect carries one, and fixing it shows the next. */
function issueCode({ field, code }: FieldError, subject: Subject): ErrorCode {
  switch (field) {
    case "name":
      return nameCode(code, subject);
    case "position":
      return "posicion-invalida";
    case "shirtNumber":
      return "dorsal-invalido";
    case "kits.name":
      if (code === "duplicate") return "equipacion-repetida";
      if (code === "required") return "equipacion-obligatoria";
      return code === "out-of-range" ? "equipacion-larga" : "datos-invalidos";
    case "kits":
      return "ultima-equipacion";
    case "kitId":
      return "sin-equipacion";
    case "opponent":
      return code === "required" ? "rival-obligatorio" : code === "out-of-range" ? "rival-largo" : "datos-invalidos";
    case "date":
      return "fecha-invalida";
    case "time":
      return code === "nonexistent-time" ? "hora-inexistente" : "hora-invalida";
    case "round":
      return "jornada-invalida";
    case "competition":
      return "competicion-larga";
    case "playerId":
    case "scorer":
      return code === "unknown-player" ? "jugador-desconocido" : "evento-invalido";
    case "event":
    case "eventId":
    case "at":
    case "type":
    case "starters":
    case "bench":
    case "targetId":
      return "evento-invalido";
    case "playersOnField":
      return "jugadores-invalido";
    case "periods":
      return "periodos-invalido";
    case "periodMinutes":
      return "minutos-invalido";
    case "substitutions.maxSubstitutions":
    case "substitutions.reentry":
      return "limite-invalido";
    default:
      return "datos-invalidos";
  }
}

export function failureCode(failure: LiveFailure, subject: Subject = "team"): ErrorCode {
  switch (failure.kind) {
    case "unauthenticated":
      return "sin-sesion";
    case "forbidden":
      return "sin-permiso";
    case "not-found":
      return "no-encontrado";
    case "invalid":
      return failure.issues[0] === undefined ? "datos-invalidos" : issueCode(failure.issues[0], subject);
    case "unavailable":
      return "no-disponible";
    case "match-started":
      return "partido-iniciado";
    case "event-not-allowed":
      return "evento-no-permitido";
    case "undo-not-allowed":
      return "deshacer-no-permitido";
    case "claim-lost":
      return "partido-reservado";
    case "match-not-over":
      return "partido-no-terminado";
  }
}

/** The code a permanent push rejection is shown with (ES-14): the same closed copy as the matching live failure. */
export function pushReasonCode(reason: PermanentReason): ErrorCode {
  switch (reason) {
    case "invalid":
    case "duplicate":
      // The sync chip stalls on it with «Reintentar» and «Descartar este evento»: reloading would not help (ES-4).
      return "evento-rechazado";
    case "event-not-allowed":
      return "evento-no-permitido";
    case "undo-not-allowed":
      return "deshacer-no-permitido";
    case "match-started":
      return "partido-iniciado";
    case "not-found":
      return "no-encontrado";
    case "forbidden":
      return "sin-permiso";
    case "claim-lost":
      return "partido-reservado";
  }
}

export function errorForCode(code: unknown): string | null {
  return typeof code === "string" && Object.hasOwn(ERRORS, code) ? ERRORS[code as ErrorCode] : null;
}

export function failureMessage(failure: LiveFailure): string {
  return ERRORS[failureCode(failure)];
}

const NOTICES = {
  guardado: "Cambios guardados.",
  creado: "Añadido correctamente.",
  archivado: "Archivado. Puedes recuperarlo desde Archivados.",
  recuperado: "Recuperado correctamente.",
  "dorsal-repetido": "Guardado. Otro jugador ya lleva ese dorsal en esa equipación; puedes dejarlo así o cambiarlo.",
} as const satisfies Record<string, string>;

export type NoticeCode = keyof typeof NOTICES;

export function noticeForCode(code: unknown): string | null {
  return typeof code === "string" && Object.hasOwn(NOTICES, code) ? NOTICES[code as NoticeCode] : null;
}
