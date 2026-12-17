import type { MatchWarning, MatchWarningCode, TacticIgnoredReason } from "@/domain/match";

type Messages = { [C in MatchWarningCode]: (warning: Extract<MatchWarning, { code: C }>) => string };

/** Why a stored swap, move or formation change had no effect (D-10): the minutes and the score never depend on it. */
const TACTIC_IGNORED: Record<TacticIgnoredReason, string> = {
  "not-started": "Un cambio táctico se anotó antes de empezar el partido y se ha ignorado.",
  "no-layout": "Un cambio táctico se ha ignorado: no había una alineación con formación.",
  "unknown-formation": "Un cambio de formación se ha ignorado: esa formación no existe para este formato.",
  "slots-mismatch": "Un cambio de formación se ha ignorado: no coincidía con los jugadores que había en el campo.",
  "not-on-field": "Un intercambio o cambio de puesto se ha ignorado: un jugador no estaba en el campo en ese momento.",
  "slot-unavailable": "Un intercambio o cambio de puesto se ha ignorado: el puesto no existía o estaba ocupado.",
};

/**
 * Spanish text of every D-10 warning. The `Messages` type makes the map exhaustive: a new warning code in the domain
 * fails the build here until it has a text. A warning informs the coach and never blocks an action (R4.10).
 */
const MESSAGES: Messages = {
  reentry: () => "Este jugador ya había salido y vuelve a entrar; el formato no lo prevé.",
  "out-not-on-field": () => "El jugador que sale no estaba en el campo.",
  "in-already-on-field": () => "El jugador que entra ya estaba en el campo.",
  "in-not-called-up": () => "El jugador que entra no estaba convocado.",
  "bench-player-on-field": () => "Ese jugador está en el campo; solo cambia con una sustitución.",
  "lineup-after-start": () => "La alineación se envió con el partido ya empezado y se ha ignorado.",
  "period-state": () => "Esa acción no encaja con el estado del reloj y se ha ignorado.",
  "void-ignored": () => "No se ha podido deshacer esa acción.",
  "goal-before-start": () => "Hay un gol anotado antes de empezar el partido.",
  "goal-ignored": () => "Un gol sin autor válido se ha ignorado.",
  "clock-not-running": () => "El gol se anotó con el reloj parado.",
  "scorer-not-on-field": () => "El autor del gol no estaba en el campo.",
  "manual-minute-ignored": () => "El minuto indicado a mano no es válido y se ha ignorado.",
  "max-substitutions": ({ count, max }) => `Se superó el límite de cambios: ${count} de ${max} permitidos.`,
  "too-many-on-field": ({ actual, expected }) => `Hay ${actual} jugadores en el campo y el formato admite ${expected}.`,
  "starters-count": ({ actual, expected }) => `La alineación tiene ${actual} titulares y el formato pide ${expected}.`,
  "period-over-duration": ({ period, limitSeconds }) =>
    `El periodo ${period} supera los ${Math.round(limitSeconds / 60)} minutos previstos.`,
  "period-count": ({ period, max }) => `Se ha empezado el periodo ${period} y el formato tiene ${max}.`,
  "late-substitution-clamped": ({ period, minute }) =>
    `El minuto ${minute} del periodo ${period} es posterior al final de lo jugado; el cambio se ha colocado al final del periodo.`,
  "late-substitution-period": ({ period, max }) =>
    `El periodo ${period} del cambio no se ha jugado o no existe (el formato tiene ${max}); el cambio no altera los minutos.`,
  "manual-minute-period": ({ period, max }) =>
    `El periodo ${period} del gol no se ha jugado o no existe (el formato tiene ${max}); el gol cuenta en el marcador y no se comprueba su autor.`,
  "unknown-event-ignored": () => "Una acción de un tipo desconocido se ha ignorado.",
  "tactic-ignored": ({ reason }) => TACTIC_IGNORED[reason],
};

export function warningMessage(warning: MatchWarning): string {
  return (MESSAGES[warning.code] as (warning: MatchWarning) => string)(warning);
}
