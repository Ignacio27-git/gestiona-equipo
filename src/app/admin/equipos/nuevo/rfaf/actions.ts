"use server";

import { redirect } from "next/navigation";

import { failureMessage, previewFailureMessage } from "@/app/admin/_messages";
import type { TeamPreview } from "@/application/importer/team-onboarding";
import { createRfafTeam, previewRfafTeam } from "@/composition";

export type RfafLinks = { calendarUrl: string; teamUrl: string };

/** What the preview step answers. `seq` grows with every answer so the form can tell a new preview from an old one. */
export type RfafPreviewState =
  | { kind: "idle"; seq: number }
  | { kind: "error"; seq: number; urls: RfafLinks; message: string }
  | { kind: "preview"; seq: number; urls: RfafLinks; preview: TeamPreview };

export type RfafConfirmState = {
  error: string | null;
  values?: { name: string; preset: string; kitName: string };
};

const text = (data: FormData, name: string): string => {
  const value = data.get(name);
  return typeof value === "string" ? value : "";
};

export async function previewRfafTeamAction(previous: RfafPreviewState, formData: FormData): Promise<RfafPreviewState> {
  const urls = { calendarUrl: text(formData, "calendarUrl"), teamUrl: text(formData, "teamUrl") };
  const seq = previous.seq + 1;
  const result = await previewRfafTeam(urls);
  if (!result.ok) return { kind: "error", seq, urls, message: previewFailureMessage(result.error) };
  return { kind: "preview", seq, urls, preview: result.value };
}

/** Reads only the five text fields; nothing the preview showed travels back from the browser (RTO-5, RTO-8). */
export async function createRfafTeamAction(_previous: RfafConfirmState, formData: FormData): Promise<RfafConfirmState> {
  const values = { name: text(formData, "name"), preset: text(formData, "preset"), kitName: text(formData, "kitName") };
  const result = await createRfafTeam({
    ...values,
    calendarUrl: text(formData, "calendarUrl"),
    teamUrl: text(formData, "teamUrl"),
  });
  if (!result.ok) return { error: failureMessage(result.error), values };
  redirect(`/admin/equipos/${result.value.id}?aviso=creado`);
}
