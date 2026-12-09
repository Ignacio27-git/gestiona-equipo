import { parse } from "node-html-parser";

import { ImporterError } from "@/application/importer/team-importer";

import { cleanText } from "./text";

// Parses the NFG_VisCalendario_Vis page (structure checked on 2026-12-09): one table per
// matchday, headed "Jornada N (dd-mm-yyyy)", then one three-cell row per match (home, score,
// away). The page carries the whole season whatever CodJornada was requested. Scores are
// obfuscated by the site and are not read. The page shows no kickoff time.

export interface CalendarMatch {
  home: string;
  away: string;
}

export interface CalendarRound {
  round: number;
  /** ISO date (YYYY-MM-DD) or null when the header has no valid date. */
  date: string | null;
  matches: CalendarMatch[];
}

function toIsoDate(day: string, month: string, year: string): string | null {
  const d = Number(day);
  const m = Number(month);
  const y = Number(year);
  const check = new Date(Date.UTC(y, m - 1, d));
  if (check.getUTCFullYear() !== y || check.getUTCMonth() !== m - 1 || check.getUTCDate() !== d) return null;
  return `${year}-${month}-${day}`;
}

export function parseCalendar(html: string): CalendarRound[] {
  const rounds: CalendarRound[] = [];
  for (const table of parse(html).querySelectorAll("table")) {
    const header = cleanText(table.querySelector("th")?.text ?? "");
    const title = /^Jornada\s+(\d+)/.exec(header);
    if (!title) continue;
    const dated = /\((\d{2})-(\d{2})-(\d{4})\)/.exec(header);
    const matches: CalendarMatch[] = [];
    for (const row of table.querySelectorAll("tr")) {
      const cells = row.querySelectorAll("td");
      if (cells.length !== 3) continue;
      matches.push({ home: cleanText(cells[0]?.text ?? ""), away: cleanText(cells[2]?.text ?? "") });
    }
    rounds.push({
      round: Number(title[1]),
      date: dated ? toIsoDate(dated[1] as string, dated[2] as string, dated[3] as string) : null,
      matches,
    });
  }
  if (rounds.length === 0) {
    throw new ImporterError("unexpected-page", "The RFAF calendar page has no matchday tables; use manual entry");
  }
  return rounds;
}
