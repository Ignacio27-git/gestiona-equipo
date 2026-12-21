import type { MatchEvent } from "@/domain/match";

import { clockTime } from "./claim-holder";

/** Spanish one-line description of an event that never reached the server: what it was, with names when it has them. */
export function orphanLabel(event: MatchEvent, nameOf: (playerId: string) => string): string {
  let what: string;
  switch (event.type) {
    case "goal-scored":
      what = event.opponentOwnGoal === true || event.scorer === undefined ? "Gol en propia puerta del rival" : `Gol de ${nameOf(event.scorer)}`;
      break;
    case "opponent-goal-scored":
      what = "Gol del rival";
      break;
    case "substitution":
      what = `Cambio: sale ${nameOf(event.outPlayerId)}, entra ${nameOf(event.inPlayerId)}`;
      break;
    case "late-substitution":
      what = `Cambio añadido: sale ${nameOf(event.outPlayerId)}, entra ${nameOf(event.inPlayerId)}`;
      break;
    case "period-started":
      what = "Inicio de periodo";
      break;
    case "period-ended":
      what = "Final de periodo";
      break;
    case "clock-paused":
      what = "Reloj parado";
      break;
    case "clock-resumed":
      what = "Reloj en marcha";
      break;
    case "void":
      what = "Corrección";
      break;
    case "lineup-set":
      what = "Alineación";
      break;
    case "bench-player-added":
    case "bench-player-removed":
      what = "Cambio en el banquillo";
      break;
    case "formation-changed":
      what = "Formación cambiada";
      break;
    case "positions-swapped":
      what = `Intercambio: ${nameOf(event.firstPlayerId)} ↔ ${nameOf(event.secondPlayerId)}`;
      break;
    case "player-moved":
      what = `Cambio de puesto: ${nameOf(event.playerId)}`;
      break;
  }
  const time = clockTime(new Date(event.at).toISOString());
  return time === null ? what : `${what} · ${time}`;
}
