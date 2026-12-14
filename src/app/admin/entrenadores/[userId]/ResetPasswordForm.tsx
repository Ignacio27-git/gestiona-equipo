"use client";

import { useActionState } from "react";

import { resetPasswordAction, type CoachFormState } from "@/app/admin/entrenadores/actions";
import { FormMessage } from "@/app/_components/form-message/FormMessage";
import { ActionButton } from "@/app/_components/action-button/ActionButton";
import { TextField } from "@/app/_components/text-field/TextField";

const INITIAL: CoachFormState = { error: null };

export function ResetPasswordForm({ userId }: { userId: string }) {
  const [state, formAction, pending] = useActionState(resetPasswordAction, INITIAL);

  return (
    <form action={formAction} className="flex flex-col gap-4">
      <input type="hidden" name="userId" value={userId} />
      <TextField
        label="Nueva contraseña (mínimo 10 caracteres)"
        name="password"
        type="password"
        autoComplete="new-password"
        required
      />
      <FormMessage error={state.error} notice={state.notice} />
      <ActionButton tone="primary" label="Cambiar contraseña" submit disabled={pending} />
    </form>
  );
}
