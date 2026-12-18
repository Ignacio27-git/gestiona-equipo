"use server";

import { previewFailureMessage, refreshFailureMessage } from "@/app/admin/_messages";
import type { RefreshPlan } from "@/application/importer/refresh-plan";
import type { ImportSummary } from "@/application/importer/team-importer";
import { importRfafTeam, refreshRfafTeam } from "@/composition";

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

/**
 * What the refresh answers: nothing yet, a refusal with its Spanish text, the plan to confirm (with the opaque
 * fingerprint to send back, and `stale` when it replaces one the data had outgrown) or the applied summary.
 */
export type RfafRefreshState =
  | { kind: "idle" }
  | { kind: "error"; message: string }
  | { kind: "preview"; plan: RefreshPlan; fingerprint: string; stale: boolean }
  | { kind: "done"; summary: ImportSummary };

/**
 * One action for both steps. It reads only the team id, the step and, to confirm, the opaque fingerprint: the
 * plan, the names and the links never travel back from the browser (RR-3, RR-8). Any step other than
 * `confirm` is a preview, which writes nothing. Nothing is logged.
 */
export async function refreshRfafTeamAction(_previous: RfafRefreshState, formData: FormData): Promise<RfafRefreshState> {
  const teamId = text(formData, "teamId");
  const result =
    text(formData, "step") === "confirm"
      ? await refreshRfafTeam({ teamId, step: "confirm", fingerprint: text(formData, "fingerprint") })
      : await refreshRfafTeam({ teamId, step: "preview" });
  if (!result.ok) return { kind: "error", message: refreshFailureMessage(result.error) };
  if (result.value.kind === "done") return { kind: "done", summary: result.value.summary };
  const { plan, fingerprint, stale } = result.value;
  return { kind: "preview", plan, fingerprint, stale };
}
