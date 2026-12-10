"use client";

import { useActionState } from "react";

import { createCoachAction, type CoachFormState } from "@/app/admin/entrenadores/actions";
import { FormMessage } from "@/app/_components/form-message/FormMessage";
import { ActionButton } from "@/app/_components/action-button/ActionButton";
import { TextField } from "@/app/_components/text-field/TextField";

const INITIAL: CoachFormState = { error: null };

export function CreateCoachForm() {
  const [state, formAction, pending] = useActionState(createCoachAction, INITIAL);

  return (
    <form action={formAction} className="flex flex-col gap-4">
      {/* Keyed by the kept values: React resets the form after the action and this restores what was typed. */}
      <div key={`${state.values?.displayName ?? ""}|${state.values?.email ?? ""}`} className="flex flex-col gap-4">
        <TextField label="Nombre" name="displayName" autoComplete="off" required defaultValue={state.values?.displayName} />
        <TextField label="Correo" name="email" type="email" autoComplete="off" required defaultValue={state.values?.email} />
      </div>
      <TextField
        label="Contraseña inicial (mínimo 10 caracteres)"
        name="password"
        type="password"
        autoComplete="new-password"
        required
      />
      <FormMessage error={state.error} />
      <ActionButton tone="primary" label="Crear entrenador" submit disabled={pending} />
    </form>
  );
}
