import { err, ok, type Result } from "@/domain/shared/result";

/** Same floor as `minimum_password_length` in supabase/config.toml; checked here before Supabase is called. */
export const MIN_PASSWORD_LENGTH = 10;

export type PasswordIssue =
  | { readonly code: "required" }
  | { readonly code: "too-short"; readonly min: number };

/** The password is returned untouched: surrounding spaces are part of it. */
export function validatePassword(value: unknown): Result<string, PasswordIssue> {
  if (typeof value !== "string" || value === "") return err({ code: "required" });
  if (value.length < MIN_PASSWORD_LENGTH) return err({ code: "too-short", min: MIN_PASSWORD_LENGTH });
  return ok(value);
}
