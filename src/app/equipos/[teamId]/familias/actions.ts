"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";

import { parseUuid } from "@/application/access/admin-guard";
import { SESSION_EXPIRED_LOGIN } from "@/application/access/route-guard";
import type { FamilyLinkResult } from "@/application/family/ports";
import { createFamilyLinkAs, deactivateFamilyLinkAs, regenerateFamilyLinkAs } from "@/composition";

import { failureText, type FamilyLinkState } from "@/app/equipos/[teamId]/familias/_lib/family-link-state";

const GENERIC_ERROR: FamilyLinkState = { kind: "error", message: failureText({ kind: "unavailable" }) };

/** Turns a use case result into the form state; an expired session leaves for the login page instead. */
function settle<T>(result: FamilyLinkResult<T>, onOk: (value: T) => FamilyLinkState): FamilyLinkState {
  if (result.ok) {
    // The page behind the form re-reads the link status; the token itself rides only in the returned state.
    refresh();
    return onOk(result.value);
  }
  if (result.error.kind === "unauthenticated") redirect(SESSION_EXPIRED_LOGIN);
  return { kind: "error", message: failureText(result.error) };
}

/**
 * The one entry point of the family link form: create, regenerate or deactivate (FL-1, FL-7, FL-8). Regenerating
 * and deactivating need `confirmed=yes` from the second step of the in-panel confirmation; the use case checks it
 * again, and RLS decides who may write at all. The plaintext token is returned here and nowhere else (FL-6).
 */
export async function familyLinkAction(_previous: FamilyLinkState, formData: FormData): Promise<FamilyLinkState> {
  const teamId = parseUuid(formData.get("teamId"));
  if (teamId === null) return { kind: "error", message: failureText({ kind: "not-found" }) };
  const confirmed = formData.get("confirmed") === "yes";

  switch (formData.get("intent")) {
    case "create":
      return settle(await createFamilyLinkAs(teamId), ({ token }) => ({ kind: "shown", token }));
    case "regenerate":
      return settle(await regenerateFamilyLinkAs(teamId, confirmed), ({ token }) => ({ kind: "shown", token }));
    case "deactivate":
      return settle(await deactivateFamilyLinkAs(teamId, confirmed), () => ({ kind: "deactivated" }));
    default:
      return GENERIC_ERROR;
  }
}
