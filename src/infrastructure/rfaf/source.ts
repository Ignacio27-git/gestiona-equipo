import { ImporterError, type SourceRef, type TeamImportSource } from "@/application/importer/team-importer";

import { ALLOWED_HOST } from "./request-policy";

// Validation of the two URLs the administrator pastes (D-28). The importer never navigates:
// it requests exactly these two pages, so they must be the expected NFG pages on the one
// allowed host. The URLs stay opaque to everything outside this folder.
const CALENDAR_PATH = "/pnfg/NPcd/NFG_VisCalendario_Vis";
const TEAM_PATH = "/pnfg/NPcd/NFG_VisEquipos";

export interface ValidSource {
  calendarUrl: string;
  teamUrl: string;
  teamRef: SourceRef;
}

function reject(detail: string): ImporterError {
  return new ImporterError("misconfigured", `The RFAF import link is not valid (${detail}); use manual entry`);
}

function checked(value: string, expectedPath: string, label: string): URL {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw reject(`${label} is not a URL`);
  }
  if (url.protocol !== "https:" || url.hostname !== ALLOWED_HOST || url.port !== "") {
    throw reject(`${label} must be an https://${ALLOWED_HOST} link`);
  }
  if (url.username !== "" || url.password !== "") throw reject(`${label} must not carry credentials`);
  if (url.pathname !== expectedPath) throw reject(`${label} is not the expected RFAF page`);
  return url;
}

export function validateSource(source: TeamImportSource): ValidSource {
  const calendar = checked(source.calendarUrl, CALENDAR_PATH, "the calendar link");
  const team = checked(source.teamUrl, TEAM_PATH, "the team link");
  const code = team.searchParams.get("Codigo_Equipo");
  if (code === null || !/^\d+$/.test(code)) throw reject("the team link has no team code");
  calendar.hash = "";
  team.hash = "";
  return { calendarUrl: calendar.href, teamUrl: team.href, teamRef: code as SourceRef };
}
