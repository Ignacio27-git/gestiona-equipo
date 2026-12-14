"use server";

import { redirect } from "next/navigation";

import { parseUuid } from "@/application/access/admin-guard";
import { SESSION_EXPIRED_LOGIN } from "@/application/access/route-guard";
import { addGuestAs } from "@/composition";

import { failureCode } from "@/app/equipos/[teamId]/_messages";

const text = (data: FormData, name: string): string => {
  const value = data.get(name);
  return typeof value === "string" ? value : "";
};

/**
 * Adds a guest to the match from the lineup screen, before kickoff (R2.4): the use case refuses with `match-started`
 * once a period has started. Like the other forms it answers with a redirect carrying one closed code. A malformed
 * id never reaches a URL. The lineup itself is recorded by the console action of `directo`, not here.
 */
export async function addGuestAction(formData: FormData): Promise<void> {
  const teamId = parseUuid(formData.get("teamId"));
  if (teamId === null) redirect("/equipos");
  const matchId = parseUuid(formData.get("matchId"));
  if (matchId === null) redirect(`/equipos/${teamId}/partidos?error=no-encontrado`);

  const lineup = `/equipos/${teamId}/partidos/${matchId}/alineacion`;
  const shirt = text(formData, "shirtNumber").trim();
  const result = await addGuestAs({
    teamId,
    matchId,
    name: text(formData, "name"),
    shirtNumber: shirt === "" ? undefined : Number(shirt),
  });

  if (result.ok) redirect(`${lineup}?aviso=creado`);
  if (result.error.kind === "unauthenticated") redirect(SESSION_EXPIRED_LOGIN);
  redirect(`${lineup}?error=${failureCode(result.error, "player")}`);
}
