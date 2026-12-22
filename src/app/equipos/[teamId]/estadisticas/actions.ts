"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { parseUuid } from "@/application/access/admin-guard";
import { parseStatsSort, statsSortCode } from "@/application/stats/presentation";

import { isStatsSortCode, STATS_SORT_COOKIE } from "@/app/equipos/[teamId]/estadisticas/_lib/sort-preference";

const ONE_YEAR_SECONDS = 60 * 60 * 24 * 365;

/**
 * Remembers the order of the season table on this device (a cookie, read back on the server) and shows the table with
 * that order in the URL. Cookies can only be set from a Server Function, hence the form behind every column header. A
 * made-up order stores nothing; a malformed team id falls back to the visitor's team list.
 */
export async function setStatsSortAction(formData: FormData): Promise<void> {
  const teamId = parseUuid(formData.get("teamId"));
  if (teamId === null) redirect("/equipos");
  const path = `/equipos/${teamId}/estadisticas`;
  const requested = formData.get("orden");
  if (!isStatsSortCode(requested)) redirect(path);
  const code = statsSortCode(parseStatsSort(requested));
  (await cookies()).set(STATS_SORT_COOKIE, code, {
    path: "/",
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: ONE_YEAR_SECONDS,
  });
  redirect(`${path}?orden=${code}`);
}
