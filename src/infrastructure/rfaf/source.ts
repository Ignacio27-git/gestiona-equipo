import {
  ImporterError,
  type SourceRef,
  type TeamImportSource,
  type TeamSourceField,
  type TeamSourceValidator,
} from "@/application/importer/team-importer";
import { err, ok } from "@/domain/shared/result";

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

type Inspected<T> = { ok: true; url: T } | { ok: false; detail: string };

function checked(value: string, expectedPath: string, label: string): Inspected<URL> {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return { ok: false, detail: `${label} is not a URL` };
  }
  if (url.protocol !== "https:" || url.hostname !== ALLOWED_HOST || url.port !== "") {
    return { ok: false, detail: `${label} must be an https://${ALLOWED_HOST} link` };
  }
  if (url.username !== "" || url.password !== "") return { ok: false, detail: `${label} must not carry credentials` };
  if (url.pathname !== expectedPath) return { ok: false, detail: `${label} is not the expected RFAF page` };
  return { ok: true, url };
}

type InspectedSource =
  | { ok: true; value: ValidSource }
  | { ok: false; fields: TeamSourceField[]; detail: string };

/** The single rule set for both pasted links. Every other entry point in this file is a view of it. */
function inspectSource(source: TeamImportSource): InspectedSource {
  const calendar = checked(source.calendarUrl, CALENDAR_PATH, "the calendar link");
  const team = checked(source.teamUrl, TEAM_PATH, "the team link");
  const fields: TeamSourceField[] = [];
  const details: string[] = [];
  if (!calendar.ok) {
    fields.push("calendarUrl");
    details.push(calendar.detail);
  }
  let code: string | null = null;
  if (!team.ok) {
    fields.push("teamUrl");
    details.push(team.detail);
  } else {
    code = team.url.searchParams.get("Codigo_Equipo");
    if (code === null || !/^\d+$/.test(code)) {
      fields.push("teamUrl");
      details.push("the team link has no team code");
    }
  }
  if (!calendar.ok || !team.ok || code === null || fields.length > 0) {
    return { ok: false, fields, detail: details[0] ?? "invalid" };
  }
  calendar.url.hash = "";
  team.url.hash = "";
  return { ok: true, value: { calendarUrl: calendar.url.href, teamUrl: team.url.href, teamRef: code as SourceRef } };
}

export function validateSource(source: TeamImportSource): ValidSource {
  const inspected = inspectSource(source);
  if (!inspected.ok) throw reject(inspected.detail);
  return inspected.value;
}

/** Validates without any I/O, reporting which pasted field is wrong (RTO-2). */
export const rfafSourceValidator: TeamSourceValidator = {
  check(source) {
    const inspected = inspectSource(source);
    if (!inspected.ok) return err(inspected.fields);
    return ok({ calendarUrl: inspected.value.calendarUrl, teamUrl: inspected.value.teamUrl });
  },
};
