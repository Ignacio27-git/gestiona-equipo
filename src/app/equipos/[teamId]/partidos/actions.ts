"use server";

import { redirect } from "next/navigation";

import { parseUuid } from "@/application/access/admin-guard";
import { SESSION_EXPIRED_LOGIN } from "@/application/access/route-guard";
import type { TeamResult } from "@/application/team/ports";
import { archiveMatchOf, restoreMatchOf, saveMatchAs } from "@/composition";

import { failureCode, type NoticeCode } from "@/app/equipos/[teamId]/_messages";
import { parseMatchForm } from "@/app/equipos/[teamId]/partidos/_lib/match-form";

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
function finish(path: string, result: TeamResult<unknown>, notice: NoticeCode | null): never {
  if (result.ok) redirect(notice === null ? path : `${path}?aviso=${notice}`);
  if (result.error.kind === "unauthenticated") redirect(SESSION_EXPIRED_LOGIN);
  redirect(`${path}?error=${failureCode(result.error)}`);
}

/**
 * Creates (no `matchId`) or edits a match. A refusal returns to the same form with one closed error code;
 * a match id that is not a uuid never reaches the URL, it goes back to the calendar as not found.
 */
export async function saveMatchAction(formData: FormData): Promise<void> {
  const teamId = teamIdOf(formData);
  const calendar = `/equipos/${teamId}/partidos`;
  const input = parseMatchForm(formData);
  const matchId = input.matchId === undefined ? undefined : parseUuid(input.matchId);
  if (matchId === null) redirect(`${calendar}?error=no-encontrado`);

  const result = await saveMatchAs({ ...input, teamId, matchId });
  if (!result.ok) finish(`${calendar}/${matchId ?? "nuevo"}`, result, null);
  finish(calendar, result, matchId === undefined ? "creado" : "guardado");
}

export async function archiveMatchAction(formData: FormData): Promise<void> {
  const teamId = teamIdOf(formData);
  finish(`/equipos/${teamId}/partidos`, await archiveMatchOf({ teamId, matchId: text(formData, "matchId") }), "archivado");
}

export async function restoreMatchAction(formData: FormData): Promise<void> {
  const teamId = teamIdOf(formData);
  finish(`/equipos/${teamId}/partidos`, await restoreMatchOf({ teamId, matchId: text(formData, "matchId") }), "recuperado");
}
