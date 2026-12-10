import type { FieldError } from "@/domain/shared/field-error";
import { err, ok, type Result } from "@/domain/shared/result";
import { validateLocalDate, validateLocalTime, type LocalDate } from "@/domain/match";

const ZONE = "Europe/Madrid";
const HOUR_MS = 3_600_000;

const formatter = new Intl.DateTimeFormat("en-GB", {
  timeZone: ZONE,
  hourCycle: "h23",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
});

export interface MadridLocal {
  readonly date: LocalDate;
  readonly time: string;
}

/** The Madrid wall-clock date and `HH:mm` of an instant (epoch ms), whatever the server's own zone is. */
export function utcToMadrid(instant: number): MadridLocal {
  const parts: Record<string, string> = {};
  for (const part of formatter.formatToParts(instant)) parts[part.type] = part.value;
  return {
    date: `${parts.year}-${parts.month}-${parts.day}`,
    time: `${parts.hour}:${parts.minute}`,
  };
}

/** The Madrid calendar day of an instant: the cutoff between upcoming and played matches. */
export function madridDate(instant: number): LocalDate {
  return utcToMadrid(instant).date;
}

/**
 * Converts a Madrid wall-clock date and time into an instant (epoch ms). Madrid is UTC+1 or UTC+2, so only
 * those two instants can show the requested wall clock: none means the time falls in the spring-forward
 * gap (`nonexistent-time`, rejected); two mean the autumn overlap, which resolves to the earlier (CEST) one.
 */
export function madridToUtc(date: unknown, time: unknown): Result<number, FieldError> {
  const validDate = validateLocalDate(date);
  if (!validDate.ok) return validDate;
  const validTime = validateLocalTime(time);
  if (!validTime.ok) return validTime;

  const [year, month, day] = validDate.value.split("-").map(Number) as [number, number, number];
  const [hours, minutes] = validTime.value.split(":").map(Number) as [number, number];
  const asIfUtc = Date.UTC(year, month - 1, day, hours, minutes);
  const matches = [asIfUtc - 2 * HOUR_MS, asIfUtc - HOUR_MS].filter((candidate) => {
    const local = utcToMadrid(candidate);
    return local.date === validDate.value && local.time === validTime.value;
  });
  const earliest = matches[0];
  if (earliest === undefined) return err({ field: "time", code: "nonexistent-time" });
  return ok(earliest);
}

