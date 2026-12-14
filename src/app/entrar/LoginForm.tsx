"use client";

import { useActionState } from "react";

import { loginAction, type LoginState } from "@/app/entrar/actions";
import { ActionButton } from "@/app/_components/action-button/ActionButton";
import { TextField } from "@/app/_components/text-field/TextField";

const INITIAL: LoginState = { error: null };

export function LoginForm({ next }: { next: string }) {
  const [state, formAction, pending] = useActionState(loginAction, INITIAL);

  return (
    <form action={formAction} className="flex flex-col gap-4">
      <input type="hidden" name="next" value={next} />
      {/* Keyed by the kept email: React resets the form after the action and this restores what was typed. */}
      <TextField
        key={state.email ?? ""}
        label="Correo"
        name="email"
        type="email"
        autoComplete="username"
        required
        defaultValue={state.email}
      />
      <TextField label="Contraseña" name="password" type="password" autoComplete="current-password" required />
      {state.error ? (
        <p role="alert" className="type-body border-l-4 border-magnet bg-board-2 px-3 py-2">
          {state.error}
        </p>
      ) : null}
      <ActionButton tone="primary" label="Entrar" submit disabled={pending} />
    </form>
  );
}
