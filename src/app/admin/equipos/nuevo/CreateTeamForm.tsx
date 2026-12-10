"use client";

import { useActionState } from "react";

import { createTeamAction, type TeamFormState } from "@/app/admin/equipos/actions";
import { FormMessage } from "@/app/_components/form-message/FormMessage";
import { ChoiceField } from "@/app/_components/choice-field/ChoiceField";
import { ActionButton } from "@/app/_components/action-button/ActionButton";
import { TextField } from "@/app/_components/text-field/TextField";

const INITIAL: TeamFormState = { error: null };

export function CreateTeamForm({ options }: { options: readonly { id: string; label: string }[] }) {
  const [state, formAction, pending] = useActionState(createTeamAction, INITIAL);

  return (
    <form action={formAction} className="flex flex-col gap-4">
      {/* Keyed by the kept values: React resets the form after the action and this restores what was typed. */}
      <div key={`${state.values?.name ?? ""}|${state.values?.preset ?? ""}`} className="flex flex-col gap-4">
        <TextField label="Nombre del equipo" name="name" autoComplete="off" required defaultValue={state.values?.name} />
        <ChoiceField name="preset" legend="Formato de partido" options={options} defaultValue={state.values?.preset} />
      </div>
      <FormMessage error={state.error} />
      <ActionButton tone="primary" label="Crear equipo" submit disabled={pending} />
    </form>
  );
}
