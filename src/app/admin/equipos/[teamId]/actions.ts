"use server";

import { previewFailureMessage } from "@/app/admin/_messages";
import type { ImportSummary } from "@/application/importer/team-importer";
import { importRfafTeam } from "@/composition";

export type RfafLinks = { calendarUrl: string; teamUrl: string };

/** What the import answers: nothing yet, a refusal with its Spanish text, or the five counts (RI-2). */
export type RfafImportState =
  | { kind: "idle" }
  | { kind: "error"; message: string; urls: RfafLinks }
  | { kind: "done"; summary: ImportSummary };

const text = (data: FormData, name: string): string => {
  const value = data.get(name);
  return typeof value === "string" ? value : "";
};

/**
 * Reads only the team id and, for a team without stored links, the two pasted links. Nothing the import
 * returned travels back from the browser, and no name is ever logged (RI-10).
 */
export async function importRfafTeamAction(_previous: RfafImportState, formData: FormData): Promise<RfafImportState> {
  const urls = { calendarUrl: text(formData, "calendarUrl"), teamUrl: text(formData, "teamUrl") };
  const result = await importRfafTeam({ teamId: text(formData, "teamId"), ...urls });
  if (!result.ok) return { kind: "error", message: previewFailureMessage(result.error), urls };
  return { kind: "done", summary: result.value };
}
