import { parse } from "node-html-parser";

import { ImporterError, type ImportedPlayer } from "@/application/importer/team-importer";

import { cleanText } from "./text";

// Parses the NFG_VisEquipos team page (structure checked on 2026-12-09). Only the team name and
// the players are read: technicians, delegates, contact data and photos are never extracted
// (rule 11). The page lists players by name only, so shirtNumber is always null for this source.

export interface ParsedSquad {
  teamName: string;
  players: ImportedPlayer[];
}

function unexpected(detail: string): ImporterError {
  return new ImporterError("unexpected-page", `The RFAF team page has an unexpected structure (${detail}); use manual entry`);
}

export function parseSquad(html: string): ParsedSquad {
  const root = parse(html);
  const teamName = cleanText(root.querySelector("span.la_roja_regular_titulo1")?.text ?? "");
  if (teamName === "") throw unexpected("no team name");

  const playersTable = root
    .querySelectorAll("table")
    .find((table) => /^Jugadores\b/.test(cleanText(table.querySelector("th")?.text ?? "")));
  if (!playersTable) throw unexpected("no players table");

  const seen = new Set<string>();
  const players: ImportedPlayer[] = [];
  for (const cell of playersTable.querySelectorAll("td")) {
    const name = cleanText(cell.text);
    if (name === "" || seen.has(name)) continue;
    seen.add(name);
    players.push({ name, shirtNumber: null });
  }
  return { teamName, players };
}
