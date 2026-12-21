import type { FamilyLinkFailure } from "@/application/family/ports";

/**
 * What the family link form can show. The token exists in plaintext only in `shown`, which lives in the client
 * component's memory: it never travels in a URL, a redirect or server-rendered HTML (FL-6).
 */
export type FamilyLinkState =
  | { readonly kind: "idle" }
  | { readonly kind: "shown"; readonly token: string }
  | { readonly kind: "deactivated" }
  | { readonly kind: "error"; readonly message: string };

export const INITIAL_STATE: FamilyLinkState = { kind: "idle" };

const GENERIC = "No se ha podido completar la operación. Inténtalo de nuevo.";

/** Closed Spanish copy for each refusal; nothing from the backend is repeated. */
export function failureText(failure: FamilyLinkFailure): string {
  switch (failure.kind) {
    case "forbidden":
      return "No tienes permiso para gestionar el enlace de este equipo.";
    case "not-found":
      return "No se ha encontrado el equipo.";
    case "exists":
      return "El equipo ya tiene un enlace activo. Si lo necesitas de nuevo, regéneralo.";
    case "missing":
      return "El equipo no tiene un enlace activo.";
    case "unconfirmed":
      return "Confirma la acción para continuar.";
    case "unauthenticated":
      return "Tu sesión ha caducado. Vuelve a entrar.";
    case "invalid":
    case "unavailable":
      return GENERIC;
  }
}

const dayFormatter = new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "short", year: "numeric", timeZone: "Europe/Madrid" });

/** The Madrid calendar day of an instant (epoch ms), as the club reads it. */
export function dateLabel(instant: number): string {
  return dayFormatter.format(new Date(instant)).replace(/\./g, "");
}
