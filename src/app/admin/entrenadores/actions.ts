"use server";

import { redirect } from "next/navigation";

import { parseUuid } from "@/application/access/admin-guard";
import {
  createCoachAccount,
  deactivateCoachAccount,
  reactivateCoachAccount,
  resetCoachAccountPassword,
} from "@/composition";

import { failureCode, failureMessage } from "@/app/admin/_messages";

export type CoachFormState = {
  error: string | null;
  notice?: string;
  /** What was typed, so a failed submit does not lose it. Never the password. */
  values?: { email: string; displayName: string };
};

const LIST = "/admin/entrenadores";
const text = (data: FormData, name: string): string => {
  const value = data.get(name);
  return typeof value === "string" ? value : "";
};

export async function createCoachAction(_previous: CoachFormState, formData: FormData): Promise<CoachFormState> {
  const values = { email: text(formData, "email"), displayName: text(formData, "displayName") };
  const result = await createCoachAccount({ ...values, password: formData.get("password") });
  if (!result.ok) return { error: failureMessage(result.error), values };
  redirect(`${LIST}?aviso=creado`);
}

export async function resetPasswordAction(_previous: CoachFormState, formData: FormData): Promise<CoachFormState> {
  const result = await resetCoachAccountPassword({ userId: formData.get("userId"), password: formData.get("password") });
  if (!result.ok) return { error: failureMessage(result.error) };
  return { error: null, notice: "Contraseña cambiada. Las sesiones abiertas de esa cuenta se han cerrado." };
}

type Outcome = { ok: true } | { ok: false; error: Parameters<typeof failureCode>[0] };

/** Back to the coach on success or refusal; a malformed id never reaches a URL, it falls back to the list. */
function backToCoach(userId: unknown, outcome: Outcome, notice: "desactivado" | "reactivado"): never {
  const id = parseUuid(userId);
  if (id === null) redirect(`${LIST}?error=${failureCode({ kind: "unavailable" })}`);
  redirect(`${LIST}/${id}?${outcome.ok ? `aviso=${notice}` : `error=${failureCode(outcome.error)}`}`);
}

export async function deactivateCoachAction(formData: FormData): Promise<void> {
  const result = await deactivateCoachAccount({ userId: formData.get("userId") });
  backToCoach(formData.get("userId"), result.ok ? { ok: true } : result, "desactivado");
}

export async function reactivateCoachAction(formData: FormData): Promise<void> {
  const result = await reactivateCoachAccount({ userId: formData.get("userId") });
  backToCoach(formData.get("userId"), result.ok ? { ok: true } : result, "reactivado");
}
