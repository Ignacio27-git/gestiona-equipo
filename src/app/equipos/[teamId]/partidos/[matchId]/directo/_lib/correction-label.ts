import type { CorrectionEntry } from "@/application/match/live-view";

/** Spanish one-line description of a correctable event: what happened and, when known, where in played time. */
export function correctionLabel(entry: CorrectionEntry): string {
  const name = (role: "scorer" | "out" | "in") => entry.players.find((player) => player.role === role)?.name ?? "?";
  let what: string;
  switch (entry.type) {
    case "goal-scored":
      what = entry.opponentOwnGoal ? "Gol en propia puerta del rival" : `Gol de ${name("scorer")}`;
      break;
    case "opponent-goal-scored":
      what = "Gol del rival";
      break;
    case "late-substitution":
      what = `Cambio añadido: sale ${name("out")}, entra ${name("in")}`;
      break;
    default:
      what = `Cambio: sale ${name("out")}, entra ${name("in")}`;
  }
  return entry.minute === null ? what : `${what} · Periodo ${entry.minute.period}, minuto ${entry.minute.minute}`;
}
