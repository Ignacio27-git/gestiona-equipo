"use server";

import { redirect } from "next/navigation";

import { sanitizeNext } from "@/application/access/route-guard";
import { signInWithPassword, signOutCurrentUser } from "@/composition";

export type LoginState = { error: string | null; email?: string };

// One message for every failure: the form must not reveal whether an email has an account (AS-9).
const GENERIC_ERROR = "Correo o contraseña incorrectos.";

export async function loginAction(_previous: LoginState, formData: FormData): Promise<LoginState> {
  const email = formData.get("email");
  const result = await signInWithPassword({ email, password: formData.get("password") });
  if (!result.ok) return { error: GENERIC_ERROR, email: typeof email === "string" ? email : undefined };
  redirect(sanitizeNext(formData.get("next")));
}

export async function logoutAction(): Promise<void> {
  await signOutCurrentUser();
  redirect("/entrar");
}
