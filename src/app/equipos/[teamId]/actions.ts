"use server";

import { redirect } from "next/navigation";

import { parseUuid } from "@/application/access/admin-guard";
import { SESSION_EXPIRED_LOGIN } from "@/application/access/route-guard";
import type { TeamResult } from "@/application/team/ports";
import { addKitToTeam, archiveKitOfTeam, renameKitOfTeam, restoreKitOfTeam, saveTeamSettingsAs } from "@/composition";

import { failureCode, type NoticeCode } from "@/app/equipos/[teamId]/_messages";
import { parseFormatForm } from "@/app/equipos/[teamId]/_lib/format-form";

const text = (data: FormData, name: string): string => {
  const value = data.get(name);
  return typeof value === "string" ? value : "";
};

/** A malformed id never reaches a URL: it falls back to the visitor's team list. */
function teamIdOf(data: FormData): string {
  const id = parseUuid(data.get("teamId"));
  if (id === null) redirect("/equipos");
  return id;
}

/** Back to `path` with a notice after success, or with a closed error code after a refusal. */
function finish(path: string, result: TeamResult<void>, notice: NoticeCode): never {
  if (result.ok) redirect(`${path}?aviso=${notice}`);
  if (result.error.kind === "unauthenticated") redirect(SESSION_EXPIRED_LOGIN);
  redirect(`${path}?error=${failureCode(result.error)}`);
}

/** Club admin only; the use case checks it again, and RLS a third time. */
export async function saveFormatAction(formData: FormData): Promise<void> {
  const teamId = teamIdOf(formData);
  const { name, format } = parseFormatForm(formData);
  finish(`/equipos/${teamId}/formato`, await saveTeamSettingsAs({ teamId, name, format }), "guardado");
}

export async function addKitAction(formData: FormData): Promise<void> {
  const teamId = teamIdOf(formData);
  finish(`/equipos/${teamId}`, await addKitToTeam({ teamId, name: text(formData, "name") }), "creado");
}

export async function renameKitAction(formData: FormData): Promise<void> {
  const teamId = teamIdOf(formData);
  const result = await renameKitOfTeam({ teamId, kitId: text(formData, "kitId"), name: text(formData, "name") });
  finish(`/equipos/${teamId}`, result, "guardado");
}

export async function archiveKitAction(formData: FormData): Promise<void> {
  const teamId = teamIdOf(formData);
  finish(`/equipos/${teamId}`, await archiveKitOfTeam({ teamId, kitId: text(formData, "kitId") }), "archivado");
}

export async function restoreKitAction(formData: FormData): Promise<void> {
  const teamId = teamIdOf(formData);
  finish(`/equipos/${teamId}`, await restoreKitOfTeam({ teamId, kitId: text(formData, "kitId") }), "recuperado");
}
