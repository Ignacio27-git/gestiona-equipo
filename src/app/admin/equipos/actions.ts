"use server";

import { redirect } from "next/navigation";

import { parseUuid } from "@/application/access/admin-guard";
import { assignCoachToTeam, createTeamFromPreset, removeCoachFromTeam } from "@/composition";

import { failureCode, failureMessage } from "@/app/admin/_messages";

export type TeamFormState = {
  error: string | null;
  values?: { name: string; preset: string; kitName: string };
};

const LIST = "/admin/equipos";
const text = (data: FormData, name: string): string => {
  const value = data.get(name);
  return typeof value === "string" ? value : "";
};

export async function createTeamAction(_previous: TeamFormState, formData: FormData): Promise<TeamFormState> {
  const values = { name: text(formData, "name"), preset: text(formData, "preset"), kitName: text(formData, "kitName") };
  const result = await createTeamFromPreset(values);
  if (!result.ok) return { error: failureMessage(result.error), values };
  redirect(`${LIST}/${result.value.id}?aviso=creado`);
}

type Outcome = { ok: true } | { ok: false; error: Parameters<typeof failureCode>[0] };

/** Back to the team after success or refusal; a malformed id never reaches a URL, it falls back to the list. */
function backToTeam(teamId: unknown, outcome: Outcome): never {
  const id = parseUuid(teamId);
  if (id === null) redirect(`${LIST}?error=${failureCode({ kind: "unavailable" })}`);
  redirect(outcome.ok ? `${LIST}/${id}` : `${LIST}/${id}?error=${failureCode(outcome.error)}`);
}

export async function assignCoachAction(formData: FormData): Promise<void> {
  const result = await assignCoachToTeam({ teamId: formData.get("teamId"), userId: formData.get("userId") });
  backToTeam(formData.get("teamId"), result.ok ? { ok: true } : result);
}

export async function removeCoachAction(formData: FormData): Promise<void> {
  const result = await removeCoachFromTeam({ teamId: formData.get("teamId"), userId: formData.get("userId") });
  backToTeam(formData.get("teamId"), result.ok ? { ok: true } : result);
}
