"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { parseUuid } from "@/application/access/admin-guard";
import { SESSION_EXPIRED_LOGIN } from "@/application/access/route-guard";
import type { TeamResult } from "@/application/team/ports";
import { archivePlayerOfSquad, movePlayerInSquad, restorePlayerOfSquad, savePlayerToSquad } from "@/composition";

import { failureCode, type NoticeCode } from "@/app/equipos/[teamId]/_messages";
import { SORT_COOKIE, sortFromCode } from "@/app/equipos/[teamId]/plantilla/_lib/sort-preference";

const ONE_YEAR_SECONDS = 60 * 60 * 24 * 365;
const NUMBER_FIELD = /^number-(.+)$/;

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
function finish(path: string, result: TeamResult<unknown>, notice: NoticeCode | null, subject: "team" | "player" = "team"): never {
  if (result.ok) redirect(notice === null ? path : `${path}?aviso=${notice}`);
  if (result.error.kind === "unauthenticated") redirect(SESSION_EXPIRED_LOGIN);
  redirect(`${path}?error=${failureCode(result.error, subject)}`);
}

/**
 * Remembers the order on this device (a cookie, read back on the server) and shows the squad. A made-up
 * order stores nothing; the kit the numbers come from only travels in the URL, and only when it is a uuid.
 */
export async function setSortAction(formData: FormData): Promise<void> {
  const teamId = teamIdOf(formData);
  const sort = sortFromCode(text(formData, "orden"));
  if (sort !== null) {
    (await cookies()).set(SORT_COOKIE, text(formData, "orden"), {
      path: "/",
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      maxAge: ONE_YEAR_SECONDS,
    });
  }
  const kitId = parseUuid(formData.get("equipacion"));
  redirect(`/equipos/${teamId}/plantilla${kitId === null ? "" : `?equipacion=${kitId}`}`);
}

/** The shirt numbers arrive as one `number-<kitId>` field per active kit; the use case judges them all. */
function numbersOf(data: FormData): Record<string, string> {
  const numbers: Record<string, string> = {};
  for (const [name, value] of data.entries()) {
    const kitId = NUMBER_FIELD.exec(name)?.[1];
    if (kitId !== undefined && typeof value === "string") numbers[kitId] = value;
  }
  return numbers;
}

/**
 * Creates (no `playerId`) or edits a player. A repeated number saves and warns instead of refusing (D-32);
 * a refusal returns to the same form with one closed error code.
 */
export async function savePlayerAction(formData: FormData): Promise<void> {
  const teamId = teamIdOf(formData);
  const playerId = text(formData, "playerId") || undefined;
  const result = await savePlayerToSquad({
    teamId,
    playerId,
    name: text(formData, "name"),
    position: text(formData, "position"),
    numbers: numbersOf(formData),
  });
  const squad = `/equipos/${teamId}/plantilla`;
  if (!result.ok) {
    finish(`${squad}/${playerId ?? "nuevo"}`, result, null, "player");
  }
  const clashed = result.value.clashes.length > 0;
  finish(squad, result, clashed ? "dorsal-repetido" : playerId === undefined ? "creado" : "guardado", "player");
}

export async function archivePlayerAction(formData: FormData): Promise<void> {
  const teamId = teamIdOf(formData);
  finish(`/equipos/${teamId}/plantilla`, await archivePlayerOfSquad({ teamId, playerId: text(formData, "playerId") }), "archivado");
}

export async function restorePlayerAction(formData: FormData): Promise<void> {
  const teamId = teamIdOf(formData);
  finish(`/equipos/${teamId}/plantilla`, await restorePlayerOfSquad({ teamId, playerId: text(formData, "playerId") }), "recuperado");
}

/** One place up or down in the manual order; no notice, the list itself shows the result. */
export async function movePlayerAction(formData: FormData): Promise<void> {
  const teamId = teamIdOf(formData);
  const result = await movePlayerInSquad({
    teamId,
    playerId: text(formData, "playerId"),
    direction: text(formData, "direction"),
  });
  finish(`/equipos/${teamId}/plantilla`, result, null);
}
