import { err, type Result } from "@/domain/shared/result";

import type { Authenticator, SignInError } from "./ports";

export interface LoginDeps {
  readonly authenticator: Authenticator;
}

/**
 * Validates the shape only; every failure, including empty input, is the same
 * generic error so the form cannot be used to probe which emails exist.
 */
export async function login(
  deps: LoginDeps,
  input: { email: unknown; password: unknown },
): Promise<Result<void, SignInError>> {
  const email = typeof input.email === "string" ? input.email.trim().toLowerCase() : "";
  const password = typeof input.password === "string" ? input.password : "";
  if (email === "" || password === "") return err("invalid-credentials");
  return deps.authenticator.signIn(email, password);
}

export async function logout(deps: LoginDeps): Promise<void> {
  await deps.authenticator.signOut();
}
