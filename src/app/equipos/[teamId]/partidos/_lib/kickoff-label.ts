import { utcToMadrid } from "@/application/match/madrid-time";

export const TIME_TO_CONFIRM = "Hora por confirmar";

const dayFormatter = new Intl.DateTimeFormat("es-ES", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });

/**
 * The day and time of a match as the club reads them: es-ES, Madrid time, whatever the server's zone is.
 * `date` is already the Madrid-local day, so it is formatted as a plain calendar day; a match without a
 * kickoff instant says its time is still to be confirmed (S13.2).
 */
export function kickoffLabel({ date, kickoffAt }: { date: string; kickoffAt: number | null }): string {
  const day = dayFormatter.format(new Date(`${date}T12:00:00Z`));
  return `${day} · ${kickoffAt === null ? TIME_TO_CONFIRM : utcToMadrid(kickoffAt).time}`;
}
